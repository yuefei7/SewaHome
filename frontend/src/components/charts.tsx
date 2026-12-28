import { type ReactNode, useState } from 'react'

function ChartTitle({ children, subtitle }: { children: ReactNode; subtitle: string }) {
  return (
    <>
      <h2 className="text-xl font-bold">{children}</h2>
      <p className="text-sm text-neutral-600">{subtitle}</p>
    </>
  )
}

export interface Column {
  label: string
  value: number
}

/** One bar for each day or month. Point at a bar or tap it to read its number. */
export function ColumnChart({
  title,
  subtitle,
  columns,
  format,
  columnHeading,
  valueHeading,
}: {
  title: string
  subtitle: string
  columns: Column[]
  /** Writes a value with its unit. */
  format: (value: number) => string
  columnHeading: string
  valueHeading: string
}) {
  const [pointed, setPointed] = useState<number>()
  const top = Math.max(0, ...columns.map(({ value }) => value))
  const total = columns.reduce((sum, { value }) => sum + value, 0)
  const column = pointed === undefined ? undefined : columns[pointed]
  return (
    <section>
      <ChartTitle subtitle={subtitle}>{title}</ChartTitle>
      <p className="mt-4 min-h-6 text-sm tabular-nums" aria-hidden>
        {column ? (
          <>
            <span className="font-semibold">{format(column.value)}</span>, {column.label}
          </>
        ) : (
          <>
            <span className="font-semibold">{format(total)}</span> in total
          </>
        )}
      </p>
      <div
        className="mt-2 flex h-40 border-b border-neutral-400"
        aria-hidden
        onPointerLeave={() => setPointed(undefined)}
      >
        {columns.map(({ label, value }, index) => (
          <div
            key={label}
            onPointerEnter={() => setPointed(index)}
            onPointerDown={() => setPointed(index)}
            className={`flex h-full flex-1 items-end px-px ${pointed === index ? 'bg-lavender' : ''}`}
          >
            <div
              className="mx-auto w-full max-w-6 rounded-t bg-brand"
              style={{ height: top > 0 ? `${(value / top) * 100}%` : 0 }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-sm text-neutral-600" aria-hidden>
        <span>{columns[0]?.label}</span>
        <span>{columns.at(-1)?.label}</span>
      </div>
      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-semibold text-brand">
          Show as a table
        </summary>
        <table className="mt-2 text-left text-sm tabular-nums">
          <thead className="text-neutral-600">
            <tr>
              <th scope="col" className="py-1 pr-10 font-semibold">
                {columnHeading}
              </th>
              <th scope="col" className="py-1 font-semibold">
                {valueHeading}
              </th>
            </tr>
          </thead>
          <tbody>
            {columns.map(({ label, value }) => (
              <tr key={label}>
                <td className="py-0.5 pr-10">{label}</td>
                <td className="py-0.5">{format(value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  )
}

/** One number with its name. Goes inside a <dl>. */
export function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="text-sm text-neutral-600">{label}</dt>
      <dd className="mt-1">
        <span className="text-2xl font-bold">{value}</span>
        {note && <span className="block text-sm text-neutral-600">{note}</span>}
      </dd>
    </div>
  )
}

/** A table whose numbers are also drawn as bars. */
export function Bars({
  title,
  subtitle,
  rows,
  empty,
}: {
  title: string
  subtitle: string
  rows: [label: string, count: number][]
  empty: string
}) {
  const top = Math.max(0, ...rows.map(([, count]) => count))
  return (
    <section>
      <ChartTitle subtitle={subtitle}>{title}</ChartTitle>
      {top === 0 ? (
        <p className="mt-4 text-neutral-600">{empty}</p>
      ) : (
        <table className="mt-4 w-full text-left">
          <thead className="sr-only">
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Bookings</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, count]) => (
              <tr key={label}>
                <th scope="row" className="w-2/5 py-1.5 pr-4 font-normal break-words">
                  {label}
                </th>
                <td className="py-1.5">
                  <span className="flex items-center gap-2">
                    {count > 0 && (
                      <span
                        className="h-4 rounded-r bg-brand"
                        style={{ width: `${(count / top) * 85}%` }}
                        aria-hidden
                      />
                    )}
                    <span className="tabular-nums">{count}</span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
