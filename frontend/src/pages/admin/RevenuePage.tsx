import { useCallback, useState } from 'react'
import { getRevenue, type Revenue } from '../../api/admin'
import { listCommission, markCommissionPaid, type WorkerCommission } from '../../api/commission'
import { toFormErrors } from '../../api/errors'
import { ColumnChart, Figure } from '../../components/charts'
import { ErrorMessage, LoadError, Loading, Pager, secondaryButton } from '../../components/ui'
import { formatRupees, formatShortMonth } from '../../lib/format'
import { useLoad } from '../../lib/useLoad'

const PAGE_SIZE = 20

export function RevenuePage() {
  const { state, reload, refresh } = useLoad(getRevenue)
  if (state.status === 'loading') return <Loading />
  if (state.status === 'error') return <LoadError onRetry={reload} />
  const revenue = state.data
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Revenue</h1>
      <p className="mt-2 max-w-2xl text-neutral-600">
        Sewa Home earns a commission. A worker’s first 3 finished jobs are free, and after those
        it is 10% of each job.
      </p>
      <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4">
        <Figure
          label="Commission earned"
          value={formatRupees(revenue.commission_paisa)}
          note={`From jobs worth ${formatRupees(revenue.value_paisa)}`}
        />
        <Figure label="Received from workers" value={formatRupees(revenue.received_paisa)} />
        <Figure label="Still owed by workers" value={formatRupees(revenue.owed_paisa)} />
        <Figure
          label="From test payments"
          value={formatRupees(revenue.test_paisa)}
          note="Not real money"
        />
      </dl>
      <div className="mt-12 grid gap-12 lg:grid-cols-2">
        <ColumnChart
          title="Commission by month"
          subtitle="From jobs finished in each of the last 12 months"
          columns={revenue.months.map(({ month, commission_paisa }) => ({
            label: formatShortMonth(month),
            value: commission_paisa,
          }))}
          format={formatRupees}
          columnHeading="Month"
          valueHeading="Commission"
        />
        <ColumnChart
          title="Value of finished jobs by month"
          subtitle="What customers pay, before commission"
          columns={revenue.months.map(({ month, value_paisa }) => ({
            label: formatShortMonth(month),
            value: value_paisa,
          }))}
          format={formatRupees}
          columnHeading="Month"
          valueHeading="Value"
        />
      </div>
      <ServiceTable services={revenue.services} />
      <WorkerCommissions onPaid={refresh} />
    </div>
  )
}

function ServiceTable({ services }: { services: Revenue['services'] }) {
  return (
    <section className="mt-14">
      <h2 className="text-xl font-bold">By service</h2>
      {services.length === 0 ? (
        <p className="mt-2 text-neutral-600">No jobs have been finished yet.</p>
      ) : (
        <div className="mt-2 relative overflow-x-auto" tabIndex={0} role="region" aria-label="By service">
          <table className="w-full max-w-3xl text-left whitespace-nowrap">
            <thead className="border-b border-neutral-300 text-sm text-neutral-600">
              <tr>
                {['Service', 'Finished jobs', 'Value', 'Commission'].map((heading) => (
                  <th key={heading} scope="col" className="py-3 pr-6 font-semibold">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {services.map((row) => (
                <tr key={row.service}>
                  <td className="py-3 pr-6 font-semibold">{row.service}</td>
                  <td className="py-3 pr-6 tabular-nums">{row.finished_jobs}</td>
                  <td className="py-3 pr-6 tabular-nums">{formatRupees(row.value_paisa)}</td>
                  <td className="py-3 pr-6 tabular-nums">{formatRupees(row.commission_paisa)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function WorkerCommissions({ onPaid }: { onPaid: () => void }) {
  const [offset, setOffset] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const load = useCallback(() => listCommission({ limit: PAGE_SIZE, offset }), [offset])
  const { state, reload, refresh } = useLoad(load)

  async function markPaid({ provider_id, owed_paisa }: WorkerCommission) {
    setBusy(true)
    setError(undefined)
    try {
      await markCommissionPaid(provider_id, owed_paisa)
      onPaid()
    } catch (failure) {
      setError(toFormErrors(failure).form)
    } finally {
      refresh()
      setBusy(false)
    }
  }

  return (
    <section className="mt-14">
      <h2 className="text-xl font-bold">By service provider</h2>
      <p className="mt-1 max-w-2xl text-neutral-600">
        Workers owe the commission for cash jobs. For online payments it is already taken off.
      </p>
      {error && (
        <div className="mt-6">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}
      {state.status === 'loading' && <Loading />}
      {state.status === 'error' && <LoadError onRetry={reload} />}
      {state.status === 'done' && state.data.total === 0 && (
        <p className="py-16 text-center text-neutral-600">No worker has finished a job yet.</p>
      )}
      {state.status === 'done' && state.data.total > 0 && (
        <>
          <div
            className="mt-6 relative overflow-x-auto"
            tabIndex={0}
            role="region"
            aria-label="Commission list"
          >
            <table className="w-full text-left whitespace-nowrap">
              <thead className="border-b border-neutral-300 text-sm text-neutral-600">
                <tr>
                  {['Worker', 'Finished jobs', 'Commission so far', 'Owes now'].map((heading) => (
                    <th key={heading} scope="col" className="py-3 pr-6 font-semibold">
                      {heading}
                    </th>
                  ))}
                  <th scope="col">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {state.data.items.map((row) => (
                  <tr key={row.provider_id} className="h-16">
                    <td className="pr-6 font-semibold">{row.provider_name}</td>
                    <td className="pr-6 tabular-nums">{row.finished_jobs}</td>
                    <td className="pr-6 tabular-nums">{formatRupees(row.total_paisa)}</td>
                    <td className="pr-6 font-semibold tabular-nums">
                      {formatRupees(row.owed_paisa)}
                    </td>
                    <td className="text-right">
                      {row.owed_paisa > 0 && (
                        <button
                          type="button"
                          className={secondaryButton}
                          disabled={busy}
                          aria-label={`Mark ${formatRupees(row.owed_paisa)} from ${row.provider_name} as paid`}
                          onClick={() => void markPaid(row)}
                        >
                          Mark as paid
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager
            offset={offset}
            pageSize={PAGE_SIZE}
            shown={state.data.items.length}
            total={state.data.total}
            onChange={setOffset}
          />
        </>
      )}
    </section>
  )
}
