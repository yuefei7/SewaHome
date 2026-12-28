import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  getMonthlyReport,
  getMonthlyReportFile,
  type MonthlyReport,
  type MonthTotals,
} from '../../api/admin'
import type { BookingStatus } from '../../api/bookings'
import { PAYMENT_METHODS } from '../../api/payments'
import {
  ErrorMessage,
  LoadError,
  Loading,
  secondaryButton,
  SelectField,
} from '../../components/ui'
import { formatMonth, formatRupees, nepalDate } from '../../lib/format'
import { useLoad } from '../../lib/useLoad'
import { STATUS_LABELS } from '../bookings/StatusBadge'

/** This month and the 23 before it, as 2026-12. */
function recentMonths(): string[] {
  const [year, month] = nepalDate().split('-').map(Number) as [number, number]
  return Array.from({ length: 24 }, (_, back) =>
    new Date(Date.UTC(year, month - 1 - back)).toISOString().slice(0, 7),
  )
}

const number = (value: number) => value.toLocaleString('en-IN')

const TOTALS: [label: string, read: (totals: MonthTotals) => string][] = [
  ['Booking requests', (t) => number(t.requests)],
  ['Declined or cancelled', (t) => number(t.cancelled)],
  ['Finished jobs', (t) => number(t.finished_jobs)],
  ['Value of finished jobs', (t) => formatRupees(t.value_paisa)],
  ['Commission earned', (t) => formatRupees(t.commission_paisa)],
  ['Commission received from workers', (t) => formatRupees(t.commission_received_paisa)],
  ['New customers', (t) => number(t.new_customers)],
  ['New service providers', (t) => number(t.new_workers)],
  ['Reviews', (t) => number(t.reviews)],
  ['Average rating', (t) => (t.rating_avg === null ? 'None' : `${t.rating_avg.toFixed(1)} of 5`)],
  ['Problems reported', (t) => number(t.complaints)],
]

export function MonthlyReportPage() {
  const months = recentMonths()
  const [params, setParams] = useSearchParams()
  const month = months.find((option) => option === params.get('month')) ?? months[0]!
  const load = useCallback(() => getMonthlyReport(month), [month])
  const { state, reload } = useLoad(load)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function download() {
    setBusy(true)
    setFailed(false)
    try {
      const url = URL.createObjectURL(await getMonthlyReportFile(month))
      const link = document.createElement('a')
      link.href = url
      link.download = `sewa-home-report-${month}.csv`
      link.click()
      // Some browsers still need the address for a moment after the click.
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6 print:max-w-none print:p-0">
      <div className="print:hidden">
        <h1 className="text-3xl font-bold tracking-tight">Monthly reports</h1>
        <div className="mt-6 flex flex-wrap items-end gap-3">
          <div className="w-56">
            <SelectField
              label="Month"
              value={month}
              onChange={(event) => setParams({ month: event.target.value })}
            >
              {months.map((option) => (
                <option key={option} value={option}>
                  {formatMonth(`${option}-01`)}
                </option>
              ))}
            </SelectField>
          </div>
          <button
            type="button"
            className={`${secondaryButton} py-2.5`}
            disabled={state.status !== 'done'}
            onClick={() => window.print()}
          >
            Print or save as PDF
          </button>
          <button
            type="button"
            className={`${secondaryButton} py-2.5`}
            disabled={busy}
            onClick={() => void download()}
          >
            Download for Excel
          </button>
        </div>
        {failed && (
          <div className="mt-4">
            <ErrorMessage>The file could not be downloaded. Try again.</ErrorMessage>
          </div>
        )}
      </div>
      {state.status === 'loading' && <Loading />}
      {state.status === 'error' && <LoadError onRetry={reload} />}
      {state.status === 'done' && (
        <Report report={state.data} unfinished={month === months[0]} />
      )}
    </div>
  )
}

function Report({ report, unfinished }: { report: MonthlyReport; unfinished: boolean }) {
  const before = new Date(report.month)
  before.setUTCMonth(before.getUTCMonth() - 1)
  const testPayments = report.payments.some(({ method }) => method !== 'cash')
  return (
    <article className="mt-10 space-y-10 print:mt-0">
      <header>
        <h2 className="text-2xl font-bold">Sewa Home, {formatMonth(report.month)}</h2>
        {unfinished && (
          <p className="mt-1 text-neutral-600">This month is not over, so the numbers can change.</p>
        )}
      </header>
      <Table
        title="Totals"
        headings={['', formatMonth(report.month), formatMonth(before.toISOString())]}
        rows={TOTALS.map(([label, read]) => [label, read(report.totals), read(report.previous)])}
        empty=""
      />
      <Table
        title="By service"
        headings={['Service', 'Requests', 'Finished jobs', 'Value', 'Commission']}
        rows={report.services.map((row) => [
          row.service,
          number(row.requests),
          number(row.finished_jobs),
          formatRupees(row.value_paisa),
          formatRupees(row.commission_paisa),
        ])}
        empty="No bookings in this month."
      />
      <Table
        title="Service providers who earned the most"
        headings={['Name', 'Finished jobs', 'Value', 'Commission']}
        rows={report.workers.map((row) => [
          row.worker,
          number(row.finished_jobs),
          formatRupees(row.value_paisa),
          formatRupees(row.commission_paisa),
        ])}
        empty="No jobs were finished in this month."
      />
      <Table
        title="Payments"
        note={testPayments ? 'Test payments move no real money.' : undefined}
        headings={['Method', 'Payments', 'Amount']}
        rows={report.payments.map((row) => [
          PAYMENT_METHODS[row.method],
          number(row.payments),
          formatRupees(row.amount_paisa),
        ])}
        empty="No payments in this month."
      />
      <Table
        title="Where this month’s requests stand now"
        headings={['Status', 'Bookings']}
        rows={(Object.keys(STATUS_LABELS) as BookingStatus[]).map((status) => [
          STATUS_LABELS[status],
          number(report.statuses[status]),
        ])}
        empty=""
      />
    </article>
  )
}

/** The first column names the row, and the others are numbers. */
function Table({
  title,
  note,
  headings,
  rows,
  empty,
}: {
  title: string
  note?: string
  headings: string[]
  rows: string[][]
  empty: string
}) {
  return (
    <section className="break-inside-avoid">
      <h3 className="text-xl font-bold">{title}</h3>
      {note && <p className="mt-1 text-neutral-600">{note}</p>}
      {rows.length === 0 ? (
        <p className="mt-2 text-neutral-600">{empty}</p>
      ) : (
        <div
          className="relative mt-2 overflow-x-auto print:overflow-visible"
          tabIndex={0}
          role="region"
          aria-label={title}
        >
          <table className="w-full">
            <thead className="border-b border-neutral-300 text-sm text-neutral-600">
              <tr>
                {headings.map((heading, index) => (
                  <th
                    key={index}
                    scope="col"
                    className={`py-2.5 font-semibold ${index === 0 ? 'pr-4 text-left' : 'pl-4 text-right'}`}
                  >
                    {heading || <span className="sr-only">What</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {rows.map(([label, ...values], index) => (
                <tr key={index}>
                  <th scope="row" className="py-2.5 pr-4 text-left font-normal break-words">
                    {label}
                  </th>
                  {values.map((value, column) => (
                    <td key={column} className="py-2.5 pl-4 text-right whitespace-nowrap tabular-nums">
                      {value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
