import { ChevronRight } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link } from 'react-router'
import { type Analytics, getAnalytics, getRevenue, type Revenue } from '../../api/admin'
import type { BookingStatus } from '../../api/bookings'
import { useAuth } from '../../auth/AuthContext'
import { Bars, ColumnChart, Figure } from '../../components/charts'
import { FilterButton, LoadError, Loading } from '../../components/ui'
import { formatRupees, formatShortDay, formatShortMonth } from '../../lib/format'
import { useLoad } from '../../lib/useLoad'
import { STATUS_LABELS } from '../bookings/StatusBadge'

const PERIODS = [7, 30, 90]

const count = (number: number) => number.toLocaleString('en-IN')
const bookingsText = (number: number) => (number === 1 ? '1 booking' : `${count(number)} bookings`)

export function OverviewPage() {
  const { user } = useAuth()
  const [days, setDays] = useState(30)
  const load = useCallback(() => Promise.all([getAnalytics(days), getRevenue()]), [days])
  const { state, reload } = useLoad(load)

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
      {user?.full_name && <p className="mt-2 text-neutral-600">Welcome, {user.full_name}</p>}
      {state.status === 'loading' && <Loading />}
      {state.status === 'error' && <LoadError onRetry={reload} />}
      {state.status === 'done' && (
        <Numbers numbers={state.data[0]} revenue={state.data[1]} days={days} onDays={setDays} />
      )}
    </div>
  )
}

function Numbers({
  numbers,
  revenue,
  days,
  onDays,
}: {
  numbers: Analytics
  revenue: Revenue
  days: number
  onDays: (days: number) => void
}) {
  const total = Object.values(numbers.bookings).reduce((sum, number) => sum + number, 0)
  const inPeriod = numbers.days.reduce((sum, { bookings }) => sum + bookings, 0)
  const thisMonth = revenue.months.at(-1)!
  const period = `Last ${days} days`

  return (
    <>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <Waiting to="/admin/verifications" count={numbers.ids_waiting} one="ID" many="IDs" />
        <Waiting
          to="/admin/complaints"
          count={numbers.open_complaints}
          one="reported problem"
          many="reported problems"
        />
      </div>

      <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4">
        <Figure
          label="Total bookings"
          value={count(total)}
          note={`${count(numbers.bookings.completed)} finished`}
        />
        <Figure
          label="Platform revenue"
          value={formatRupees(numbers.commission_paisa)}
          note={`${formatRupees(thisMonth.commission_paisa)} this month`}
        />
        <Figure
          label="Customers"
          value={count(numbers.customers)}
          note={`${count(numbers.new_customers)} new in ${days} days`}
        />
        <Figure
          label="Service providers"
          value={count(numbers.workers)}
          note={`${count(numbers.verified_workers)} verified, ${count(numbers.new_workers)} new in ${days} days`}
        />
        <Figure
          label="Value of finished jobs"
          value={formatRupees(numbers.finished_value_paisa)}
        />
        <Figure
          label="Commission still owed"
          value={formatRupees(numbers.commission_owed_paisa)}
          note="By workers paid in cash"
        />
        <Figure
          label="Average rating"
          value={numbers.rating_avg === null ? 'None yet' : `${numbers.rating_avg.toFixed(1)} of 5`}
          note={numbers.rating_count === 1 ? '1 review' : `${count(numbers.rating_count)} reviews`}
        />
        <Figure label="Suspended accounts" value={count(numbers.suspended_users)} />
      </dl>

      <div className="mt-12 flex flex-wrap gap-2" role="group" aria-label="Days to show">
        {PERIODS.map((option) => (
          <FilterButton key={option} active={option === days} onClick={() => onDays(option)}>
            {option} days
          </FilterButton>
        ))}
      </div>
      <div className="mt-6 grid gap-12 lg:grid-cols-2">
        <ColumnChart
          title="Bookings requested"
          subtitle={period}
          columns={numbers.days.map(({ day, bookings }) => ({
            label: formatShortDay(day),
            value: bookings,
          }))}
          format={bookingsText}
          columnHeading="Day"
          valueHeading="Bookings"
        />
        <Bars
          title="Most requested services"
          subtitle={`${period}, ${bookingsText(inPeriod)}`}
          rows={numbers.services.map(({ service, bookings }) => [service, bookings])}
          empty={`No bookings in the last ${days} days.`}
        />
        <ColumnChart
          title="Platform revenue"
          subtitle="Commission from jobs finished in each of the last 12 months"
          columns={revenue.months.map(({ month, commission_paisa }) => ({
            label: formatShortMonth(month),
            value: commission_paisa,
          }))}
          format={formatRupees}
          columnHeading="Month"
          valueHeading="Commission"
        />
        <Bars
          title="Bookings by status"
          subtitle="All bookings"
          rows={(Object.keys(STATUS_LABELS) as BookingStatus[]).map((status) => [
            STATUS_LABELS[status],
            numbers.bookings[status],
          ])}
          empty="No bookings yet."
        />
      </div>
    </>
  )
}

function Waiting({
  to,
  count,
  one,
  many,
}: {
  to: string
  count: number
  one: string
  many: string
}) {
  return (
    <Link
      to={to}
      className={`flex items-center justify-between gap-3 rounded-lg px-4 py-3.5 ${count > 0 ? 'bg-lavender font-semibold text-brand-dark hover:underline' : 'bg-neutral-100 text-neutral-600'}`}
    >
      {count === 0
        ? `No ${many} waiting`
        : count === 1
          ? `1 ${one} is waiting for you`
          : `${count} ${many} are waiting for you`}
      <ChevronRight className="size-5 shrink-0" aria-hidden />
    </Link>
  )
}
