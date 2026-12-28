import type { District, Role, User } from './auth'
import type { BookingStatus } from './bookings'
import { api } from './client'
import type { Complaint, ComplaintStatus } from './complaints'
import type { Payment, PaymentMethod, PaymentStatus } from './payments'
import type { VerificationStatus } from './profiles'
import type { Review } from './reviews'
import type { Category } from './services'
import type { ReviewStatus, Verification } from './verification'

export interface AdminProfile {
  /** Null until they give one. */
  full_name: string | null
  email: string
  phone: string
  photo_url: string | null
}

export const getAdminProfile = async () => (await api.get<AdminProfile>('/admin/me')).data
export const updateAdminProfile = async (changes: { full_name: string; phone: string }) =>
  (await api.patch<AdminProfile>('/admin/me', changes)).data
export async function uploadAdminPhoto(file: File) {
  const form = new FormData()
  form.set('file', file)
  return (await api.post<AdminProfile>('/admin/me/photo', form)).data
}
/** Changing either one signs the administrator out everywhere else. */
export const updateAdminLogin = async (
  changes: { current_password: string } & ({ email: string } | { new_password: string }),
) => (await api.post<AdminProfile>('/admin/me/login', changes)).data

/** Someone with an account. What only workers have is null for everyone else. */
export interface Person extends User {
  photo_url: string | null
  bookings: number
  finished_jobs: number
  finished_value_paisa: number
  /** Bookings where the customer said that the worker did not come. */
  missed_jobs: number
  provider_id: string | null
  district: District | null
  verification_status: VerificationStatus | null
  rating_avg: number | null
  rating_count: number | null
  jobs: string[]
}

export interface PersonDetail extends Person {
  bio: string | null
  years_experience: number | null
  commission_owed_paisa: number | null
  complaints_sent: number
  complaints_about: number
  suspension_reason: string | null
}

export const listUsers = async (params: {
  role?: Role
  verification_status?: VerificationStatus
  active?: boolean
  q?: string
  limit: number
  offset: number
}) =>
  (await api.get<{ items: Person[]; total: number }>('/admin/users', { params })).data
export const getPerson = async (id: string) =>
  (await api.get<PersonDetail>(`/admin/users/${id}`)).data
export const updatePerson = async (id: string, changes: { full_name: string; phone: string }) =>
  (await api.patch<PersonDetail>(`/admin/users/${id}`, changes)).data
export const suspendUser = (id: string, reason: string) =>
  api.patch(`/admin/users/${id}/suspend`, { is_suspended: true, reason })
export const reactivateUser = (id: string) =>
  api.patch(`/admin/users/${id}/suspend`, { is_suspended: false })

export interface AdminBooking {
  id: string
  status: BookingStatus
  service: string
  customer_name: string
  provider_name: string
  district: District
  start: string
  end: string
  price_paisa: number
  created_at: string
}

export const listAllBookings = async (params: {
  status?: BookingStatus
  q?: string
  user_id?: string
  limit: number
  offset: number
}) =>
  (await api.get<{ items: AdminBooking[]; total: number }>('/admin/bookings', { params })).data

export interface AdminComplaint extends Complaint {
  raised_by: User
  /** The other side of the booking. */
  about: User
  booking: { id: string; status: BookingStatus; service: string; start: string }
}

export const listComplaints = async (params: {
  status: ComplaintStatus
  limit: number
  offset: number
}) =>
  (await api.get<{ items: AdminComplaint[]; total: number }>('/admin/complaints', { params })).data
export const answerComplaint = (
  id: string,
  status: Exclude<ComplaintStatus, 'open'>,
  answer: string,
) => api.patch(`/admin/complaints/${id}`, { status, answer })

export interface Analytics {
  customers: number
  workers: number
  /** Joined in the chosen days. */
  new_customers: number
  new_workers: number
  verified_workers: number
  suspended_users: number
  ids_waiting: number
  open_complaints: number
  bookings: Record<BookingStatus, number>
  finished_value_paisa: number
  commission_paisa: number
  commission_owed_paisa: number
  rating_avg: number | null
  rating_count: number
  days: { day: string; bookings: number }[]
  services: { service: string; bookings: number }[]
}

export const getAnalytics = async (days: number) =>
  (await api.get<Analytics>('/admin/analytics', { params: { days } })).data

interface Earnings {
  finished_jobs: number
  value_paisa: number
  commission_paisa: number
}

export interface Revenue {
  value_paisa: number
  commission_paisa: number
  received_paisa: number
  owed_paisa: number
  /** From test payments, which move no real money. */
  test_paisa: number
  /** The last 12 months. Each `month` is its first day. */
  months: (Earnings & { month: string })[]
  services: (Earnings & { service: string })[]
}

export const getRevenue = async () => (await api.get<Revenue>('/admin/revenue')).data

export interface MonthTotals extends Earnings {
  requests: number
  cancelled: number
  commission_received_paisa: number
  new_customers: number
  new_workers: number
  reviews: number
  rating_avg: number | null
  complaints: number
}

export interface MonthlyReport {
  month: string
  totals: MonthTotals
  previous: MonthTotals
  statuses: Record<BookingStatus, number>
  services: (Earnings & { service: string; requests: number })[]
  workers: (Earnings & { worker: string })[]
  payments: { method: PaymentMethod; payments: number; amount_paisa: number }[]
}

/** The month is written as 2026-12. */
export const getMonthlyReport = async (month: string) =>
  (await api.get<MonthlyReport>('/admin/reports/monthly', { params: { month } })).data
export const getMonthlyReportFile = async (month: string) =>
  (
    await api.get<Blob>('/admin/reports/monthly/csv', {
      params: { month },
      responseType: 'blob',
    })
  ).data

export interface Activity {
  id: string
  /** Their email, if they have not given a name. */
  admin_name: string
  action: string
  /** Null if what it was about has been deleted. */
  target: string | null
  details: Record<string, unknown>
  created_at: string
}

export const listActivity = async (params: { limit: number; offset: number }) =>
  (await api.get<{ items: Activity[]; total: number }>('/admin/logs', { params })).data

export interface AdminCategory extends Category {
  is_active: boolean
  provider_count: number
}

export interface CategoryInput {
  name: string
  description: string
  is_care_service: boolean
}

export const listAllCategories = async () =>
  (await api.get<AdminCategory[]>('/admin/services')).data
export const createCategory = async (data: CategoryInput) =>
  (await api.post<AdminCategory>('/admin/services', data)).data
export function uploadCategoryImage(id: string, file: File) {
  const form = new FormData()
  form.set('file', file)
  return api.post(`/admin/services/${id}/image`, form)
}
export const removeCategoryImage = (id: string) => api.delete(`/admin/services/${id}/image`)
export const updateCategory = (
  id: string,
  changes: Partial<CategoryInput & { is_active: boolean }>,
) => api.patch(`/admin/services/${id}`, changes)
export const deleteCategory = (id: string) => api.delete(`/admin/services/${id}`)

export interface AdminVerification extends Verification {
  id: string
  provider_name: string
  district: District
  has_document: boolean
  jobs: string[]
}

export const listVerifications = async (params: {
  status: ReviewStatus
  limit: number
  offset: number
}) =>
  (await api.get<{ items: AdminVerification[]; total: number }>('/admin/verifications', { params }))
    .data
export const getDocument = async (id: string) =>
  (await api.get<Blob>(`/admin/verifications/${id}/document`, { responseType: 'blob' })).data
export const approveVerification = (id: string) => api.post(`/admin/verifications/${id}/approve`)
export const rejectVerification = (id: string, reason: string) =>
  api.post(`/admin/verifications/${id}/reject`, { reason })

export interface AdminPayment extends Payment {
  booking_id: string
  service: string
  customer_name: string
  provider_name: string
  created_at: string
}

export const listPayments = async (params: {
  status?: PaymentStatus
  limit: number
  offset: number
}) =>
  (await api.get<{ items: AdminPayment[]; total: number }>('/admin/payments', { params })).data

export interface AdminReview extends Review {
  id: string
  customer_name: string
  provider_name: string
  service: string
}

export const listAllReviews = async (params: {
  hidden?: boolean
  rating?: number
  q?: string
  user_id?: string
  limit: number
  offset: number
}) => (await api.get<{ items: AdminReview[]; total: number }>('/admin/reviews', { params })).data
export const hideReview = (id: string, is_hidden: boolean) =>
  api.patch(`/admin/reviews/${id}/hide`, { is_hidden })
