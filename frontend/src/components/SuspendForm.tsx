import { reactivateUser, suspendUser } from '../api/admin'
import type { User } from '../api/auth'
import { useForm } from '../lib/useForm'
import { ErrorMessage, secondaryButton, TextArea } from './ui'

/** Suspending cannot be fully undone, so both ways ask first. */
export function SuspendForm({
  user,
  name,
  onDone,
  onCancel,
}: {
  user: User
  name: string
  onDone: () => void
  onCancel: () => void
}) {
  const { errors, busy, onSubmit } = useForm(async (values) => {
    if (user.is_active) await suspendUser(user.id, values.reason!)
    else await reactivateUser(user.id)
    onDone()
  })
  return (
    <form onSubmit={onSubmit} className="max-w-xl space-y-4">
      {user.is_active ? (
        <>
          <p>
            {name} is signed out at once and cannot log in. Bookings that have not started are
            cancelled, and the other person is told. Letting {name} back in later does not bring
            those bookings back.
          </p>
          <TextArea
            label="Reason"
            name="reason"
            rows={2}
            autoFocus
            required
            minLength={5}
            maxLength={500}
            hint="Only administrators see this."
            error={errors.fields.reason}
          />
        </>
      ) : (
        <p>{name} can log in and use the site again. Cancelled bookings stay cancelled.</p>
      )}
      {errors.form && <ErrorMessage>{errors.form}</ErrorMessage>}
      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={busy}
          className={`rounded-lg px-5 py-2.5 font-semibold text-white disabled:opacity-70 ${user.is_active ? 'bg-red-700 hover:bg-red-800' : 'bg-brand hover:bg-brand-dark'}`}
        >
          {user.is_active ? 'Suspend account' : 'Let back in'}
        </button>
        <button type="button" className={secondaryButton} disabled={busy} onClick={onCancel}>
          Go back
        </button>
      </div>
    </form>
  )
}
