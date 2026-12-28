import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router'
import {
  getPerson,
  listAllBookings,
  listAllReviews,
  type PersonDetail,
  updatePerson,
} from '../../api/admin'
import { nullIfMissing } from '../../api/errors'
import { Avatar } from '../../components/Avatar'
import { Figure } from '../../components/charts'
import { RatingSummary, Stars } from '../../components/Stars'
import { SuspendForm } from '../../components/SuspendForm'
import {
  ErrorMessage,
  LoadError,
  Loading,
  Pager,
  secondaryButton,
  SubmitButton,
  TextField,
} from '../../components/ui'
import { formatDate, formatExperience, formatPhone, formatRupees } from '../../lib/format'
import { useForm } from '../../lib/useForm'
import { useLoad } from '../../lib/useLoad'
import { BookingTable } from './BookingTable'
import { ID_LABELS } from './PeoplePage'

/** Everything about one customer or worker, and what can be done about them. */
export function PersonPage() {
  const { id = '' } = useParams()
  const load = useCallback(() => nullIfMissing(getPerson(id)), [id])
  const { state, reload, refresh, replace } = useLoad(load)
  if (state.status === 'loading') return <Loading />
  if (state.status === 'error') return <LoadError onRetry={reload} />
  const person = state.data
  if (!person || person.role === 'admin') {
    return <p className="px-4 py-20 text-center text-lg font-semibold">This person was not found.</p>
  }
  const worker = person.role === 'provider'
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
      <Link
        to={worker ? '/admin/workers' : '/admin/customers'}
        className="font-semibold text-brand underline underline-offset-2"
      >
        {worker ? 'All service providers' : 'All customers'}
      </Link>
      <Header person={person} onSaved={replace} onChanged={refresh} />

      <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4">
        <Figure
          label="Bookings"
          value={String(person.bookings)}
          note={`${person.finished_jobs} finished, ${person.missed_jobs} missed${worker ? '' : ' by the worker'}`}
        />
        <Figure
          label={worker ? 'Earned from finished jobs' : 'Spent on finished jobs'}
          value={formatRupees(person.finished_value_paisa)}
          note={worker ? 'Before commission' : undefined}
        />
        {worker && (
          <Figure label="Commission owed" value={formatRupees(person.commission_owed_paisa ?? 0)} />
        )}
        <Figure
          label="Reported problems"
          value={`${person.complaints_about} about them`}
          note={`${person.complaints_sent} sent by them`}
        />
      </dl>
      {worker && <WorkerDetails person={person} />}
      <Bookings userId={person.id} />
      <Reviews userId={person.id} />
    </div>
  )
}

function Header({
  person,
  onSaved,
  onChanged,
}: {
  person: PersonDetail
  onSaved: (person: PersonDetail) => void
  onChanged: () => void
}) {
  const [open, setOpen] = useState<'edit' | 'status'>()
  const name = person.full_name ?? person.email
  return (
    <>
      <div className="mt-5 flex flex-wrap items-start justify-between gap-5">
        <div className="flex min-w-0 items-center gap-5">
          <Avatar name={name} photoUrl={person.photo_url} />
          <div className="min-w-0">
            <h1 className="text-3xl font-bold tracking-tight break-words">{name}</h1>
            <p className="mt-1 break-words text-neutral-600">
              {person.email}, <span className="tabular-nums">{formatPhone(person.phone)}</span>
            </p>
            <p className="text-neutral-600">
              {person.role === 'provider' ? 'Service provider' : 'Customer'} since{' '}
              {formatDate(person.created_at)}
            </p>
          </div>
        </div>
        {!open && (
          <div className="flex gap-2">
            <button type="button" className={secondaryButton} onClick={() => setOpen('edit')}>
              Edit
            </button>
            <button type="button" className={secondaryButton} onClick={() => setOpen('status')}>
              {person.is_active ? 'Suspend' : 'Let back in'}
            </button>
          </div>
        )}
      </div>
      {!person.is_active && (
        <p className="mt-5 rounded-lg bg-red-50 px-4 py-3 break-words text-red-800">
          <span className="font-semibold">Suspended.</span> {person.suspension_reason}
        </p>
      )}
      {open === 'edit' && (
        <EditForm
          person={person}
          onSaved={(saved) => {
            onSaved(saved)
            setOpen(undefined)
          }}
          onCancel={() => setOpen(undefined)}
        />
      )}
      {open === 'status' && (
        <div className="mt-6">
          <SuspendForm
            user={person}
            name={name}
            onDone={() => {
              setOpen(undefined)
              onChanged()
            }}
            onCancel={() => setOpen(undefined)}
          />
        </div>
      )}
    </>
  )
}

function EditForm({
  person,
  onSaved,
  onCancel,
}: {
  person: PersonDetail
  onSaved: (person: PersonDetail) => void
  onCancel: () => void
}) {
  const { errors, busy, onSubmit } = useForm(async (values) => {
    onSaved(await updatePerson(person.id, { full_name: values.full_name!, phone: values.phone! }))
  })
  return (
    <form onSubmit={onSubmit} className="mt-6 max-w-xl space-y-5">
      {errors.form && <ErrorMessage>{errors.form}</ErrorMessage>}
      <TextField
        label="Full name"
        name="full_name"
        required
        minLength={2}
        maxLength={100}
        defaultValue={person.full_name ?? ''}
        hint={
          person.verification_status === 'approved'
            ? 'Their ID was checked with this name, so it should stay the same as on the ID.'
            : undefined
        }
        error={errors.fields.full_name}
      />
      <TextField
        label="Mobile number"
        name="phone"
        type="tel"
        required
        maxLength={30}
        defaultValue={person.phone}
        error={errors.fields.phone}
      />
      <div className="flex gap-2">
        <div>
          <SubmitButton busy={busy}>Save changes</SubmitButton>
        </div>
        <button type="button" className={secondaryButton} disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

function WorkerDetails({ person }: { person: PersonDetail }) {
  const rows = [
    ['ID check', ID_LABELS[person.verification_status!]],
    ['Services', person.jobs.join(', ') || 'None yet'],
    ['District', person.district],
    ['Experience', formatExperience(person.years_experience!)],
  ]
  return (
    <section className="mt-12">
      <h2 className="text-xl font-bold">Worker profile</h2>
      <dl className="mt-3 max-w-3xl divide-y divide-neutral-200 border-y border-neutral-200">
        {rows.map(([label, value]) => (
          <div key={label} className="grid gap-x-6 py-2.5 sm:grid-cols-[10rem_1fr]">
            <dt className="text-neutral-600">{label}</dt>
            <dd className="break-words">{value}</dd>
          </div>
        ))}
        <div className="grid gap-x-6 py-2.5 sm:grid-cols-[10rem_1fr]">
          <dt className="text-neutral-600">Rating</dt>
          <dd>
            <RatingSummary average={person.rating_avg} count={person.rating_count!} />
          </dd>
        </div>
        {person.bio && (
          <div className="grid gap-x-6 py-2.5 sm:grid-cols-[10rem_1fr]">
            <dt className="text-neutral-600">About</dt>
            <dd className="break-words whitespace-pre-line">{person.bio}</dd>
          </div>
        )}
      </dl>
      {person.verification_status !== 'approved' && (
        <Link
          to="/admin/verifications"
          className="mt-3 inline-block font-semibold text-brand underline underline-offset-2"
        >
          Go to ID checks
        </Link>
      )}
    </section>
  )
}

const PAGE_SIZE = 10

function Bookings({ userId }: { userId: string }) {
  const [offset, setOffset] = useState(0)
  const load = useCallback(
    () => listAllBookings({ user_id: userId, limit: PAGE_SIZE, offset }),
    [userId, offset],
  )
  const { state, reload } = useLoad(load)
  return (
    <section className="mt-12">
      <h2 className="text-xl font-bold">Bookings</h2>
      {state.status === 'loading' && <Loading />}
      {state.status === 'error' && <LoadError onRetry={reload} />}
      {state.status === 'done' && state.data.total === 0 && (
        <p className="mt-2 text-neutral-600">No bookings yet.</p>
      )}
      {state.status === 'done' && state.data.total > 0 && (
        <>
          <BookingTable bookings={state.data.items} />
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

function Reviews({ userId }: { userId: string }) {
  const [offset, setOffset] = useState(0)
  const load = useCallback(
    () => listAllReviews({ user_id: userId, limit: PAGE_SIZE, offset }),
    [userId, offset],
  )
  const { state, reload } = useLoad(load)
  return (
    <section className="mt-12">
      <h2 className="text-xl font-bold">Reviews</h2>
      {state.status === 'loading' && <Loading />}
      {state.status === 'error' && <LoadError onRetry={reload} />}
      {state.status === 'done' && state.data.total === 0 && (
        <p className="mt-2 text-neutral-600">No reviews yet.</p>
      )}
      {state.status === 'done' && state.data.total > 0 && (
        <>
          <ul className="mt-3 divide-y divide-neutral-200 border-y border-neutral-200">
            {state.data.items.map((review) => (
              <li key={review.id} className="py-4">
                <p className="font-semibold break-words">
                  {review.customer_name} about {review.provider_name}
                  {review.is_hidden && (
                    <span className="ml-2 font-normal text-neutral-600">(hidden)</span>
                  )}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 text-neutral-600">
                  <Stars rating={review.rating} />
                  {review.service}, {formatDate(review.created_at)}
                </div>
                {review.comment && (
                  <p className="mt-2 break-words whitespace-pre-line">{review.comment}</p>
                )}
              </li>
            ))}
          </ul>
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
