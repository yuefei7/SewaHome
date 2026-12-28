import { useCallback } from 'react'
import { Link, useSearchParams } from 'react-router'
import { listUsers, type Person } from '../../api/admin'
import type { VerificationStatus } from '../../api/profiles'
import { Avatar } from '../../components/Avatar'
import { SearchBox } from '../../components/SearchBox'
import { RatingSummary } from '../../components/Stars'
import { FilterButton, LoadError, Loading, Pager } from '../../components/ui'
import { formatDate, formatPhone, formatRupees } from '../../lib/format'
import { useLoad } from '../../lib/useLoad'

const PAGE_SIZE = 20

export const ID_LABELS: Record<VerificationStatus, string> = {
  unsubmitted: 'No ID sent',
  pending: 'ID waiting',
  approved: 'Verified',
  rejected: 'ID rejected',
}

interface Filter {
  name: string
  label: string
  query: { active?: boolean; verification_status?: VerificationStatus }
}

const CUSTOMER_FILTERS: Filter[] = [
  { name: '', label: 'Everyone', query: {} },
  { name: 'active', label: 'Active', query: { active: true } },
  { name: 'suspended', label: 'Suspended', query: { active: false } },
]

const WORKER_FILTERS: Filter[] = [
  { name: '', label: 'Everyone', query: {} },
  ...(['approved', 'pending', 'unsubmitted', 'rejected'] as const).map((status) => ({
    name: status,
    label: ID_LABELS[status],
    query: { verification_status: status },
  })),
  { name: 'suspended', label: 'Suspended', query: { active: false } },
]

const PAGES = {
  customer: {
    title: 'Customers',
    filters: CUSTOMER_FILTERS,
    headings: ['Name', 'Phone', 'Joined', 'Bookings', 'Finished', 'Spent', 'Account'],
  },
  provider: {
    title: 'Service providers',
    filters: WORKER_FILTERS,
    headings: ['Name', 'Phone', 'ID check', 'Services', 'Rating', 'Finished', 'Earned', 'Account'],
  },
}

/** The search and filter are in the address, so Back returns to the same list. */
export function PeoplePage({ role }: { role: 'customer' | 'provider' }) {
  const { title, filters, headings } = PAGES[role]
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const filter = filters.find(({ name }) => name === params.get('show')) ?? filters[0]!
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1)
  const offset = (page - 1) * PAGE_SIZE
  const load = useCallback(
    () => listUsers({ role, ...filter.query, q: q || undefined, limit: PAGE_SIZE, offset }),
    [role, filter, q, offset],
  )
  const { state, reload } = useLoad(load)

  const show = (next: { q?: string; show?: string; page?: string }) => {
    const all = { q, show: filter.name, ...next }
    setParams(Object.fromEntries(Object.entries(all).filter(([, value]) => value)))
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      <SearchBox label="Name, email or phone" value={q} onSearch={(text) => show({ q: text })} />
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filter the list">
        {filters.map(({ name, label }) => (
          <FilterButton key={name} active={name === filter.name} onClick={() => show({ show: name })}>
            {label}
          </FilterButton>
        ))}
      </div>

      {state.status === 'loading' && <Loading />}
      {state.status === 'error' && <LoadError onRetry={reload} />}
      {state.status === 'done' && state.data.items.length === 0 && (
        <p className="py-16 text-center text-neutral-600">
          {q ? `Nobody here matches “${q}”.` : 'Nobody here yet.'}
        </p>
      )}
      {state.status === 'done' && state.data.items.length > 0 && (
        <>
          <p role="status" className="mt-6 text-neutral-600">
            {state.data.total === 1 ? '1 person' : `${state.data.total} people`}
          </p>
          <div className="relative mt-2 overflow-x-auto" tabIndex={0} role="region" aria-label={title}>
            <table className="w-full text-left whitespace-nowrap">
              <thead className="border-b border-neutral-300 text-sm text-neutral-600">
                <tr>
                  {headings.map((heading) => (
                    <th key={heading} scope="col" className="py-3 pr-6 font-semibold">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {state.data.items.map((person) => (
                  <Row key={person.id} person={person} />
                ))}
              </tbody>
            </table>
          </div>
          <Pager
            offset={offset}
            pageSize={PAGE_SIZE}
            shown={state.data.items.length}
            total={state.data.total}
            onChange={(next) => show({ page: String(next / PAGE_SIZE + 1) })}
          />
        </>
      )}
    </div>
  )
}

function Row({ person }: { person: Person }) {
  const name = person.full_name ?? person.email
  return (
    <tr>
      <td className="py-3 pr-6">
        <span className="flex items-center gap-3">
          {person.role === 'provider' && (
            <Avatar name={name} photoUrl={person.photo_url} size="tiny" />
          )}
          <span>
            <Link
              to={`/admin/people/${person.id}`}
              className="font-semibold text-brand underline underline-offset-2"
            >
              {name}
            </Link>
            <span className="block text-sm text-neutral-600">{person.email}</span>
          </span>
        </span>
      </td>
      <td className="pr-6 tabular-nums">{formatPhone(person.phone)}</td>
      {person.role === 'provider' ? (
        <>
          <td className="pr-6">{ID_LABELS[person.verification_status!]}</td>
          <td className="max-w-56 min-w-44 py-3 pr-6 whitespace-normal">{person.jobs.join(', ') || 'None yet'}</td>
          <td className="pr-6">
            <RatingSummary average={person.rating_avg} count={person.rating_count!} />
          </td>
        </>
      ) : (
        <>
          <td className="pr-6 tabular-nums">{formatDate(person.created_at)}</td>
          <td className="pr-6 tabular-nums">{person.bookings}</td>
        </>
      )}
      <td className="pr-6 tabular-nums">
        {person.finished_jobs}
        {person.role === 'provider' && person.missed_jobs > 0 && (
          <span className="block text-sm font-semibold text-red-700">
            {person.missed_jobs} missed
          </span>
        )}
      </td>
      <td className="pr-6 tabular-nums">{formatRupees(person.finished_value_paisa)}</td>
      <td className={`pr-6 ${person.is_active ? '' : 'font-semibold text-red-700'}`}>
        {person.is_active ? 'Active' : 'Suspended'}
      </td>
    </tr>
  )
}
