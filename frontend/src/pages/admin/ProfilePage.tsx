import { useState } from 'react'
import {
  type AdminProfile,
  getAdminProfile,
  listUsers,
  type Person,
  updateAdminLogin,
  updateAdminProfile,
  uploadAdminPhoto,
} from '../../api/admin'
import { FieldProblem } from '../../api/errors'
import { useAuth } from '../../auth/AuthContext'
import { PhotoForm } from '../../components/PhotoForm'
import {
  ErrorMessage,
  LoadError,
  Loading,
  PasswordField,
  SubmitButton,
  SuccessMessage,
  TextField,
} from '../../components/ui'
import { useForm } from '../../lib/useForm'
import { useLoad } from '../../lib/useLoad'

const load = () =>
  Promise.all([getAdminProfile(), listUsers({ role: 'admin', limit: 100, offset: 0 })])

export function ProfilePage() {
  const { state, reload } = useLoad(load)
  if (state.status === 'loading') return <Loading />
  if (state.status === 'error') return <LoadError onRetry={reload} />
  const [profile, admins] = state.data
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-12">
      <h1 className="text-3xl font-bold tracking-tight">My profile</h1>
      <PhotoForm
        name={profile.full_name ?? profile.email}
        initial={profile.photo_url}
        upload={uploadAdminPhoto}
        hint="Only administrators are shown this."
      />
      <DetailsForm profile={profile} />
      <EmailForm email={profile.email} />
      <PasswordForm />
      <Administrators people={admins.items} />
    </div>
  )
}

function DetailsForm({ profile }: { profile: AdminProfile }) {
  const { setFullName } = useAuth()
  const [saved, setSaved] = useState(false)
  const { errors, busy, onSubmit } = useForm(async (values) => {
    setSaved(false)
    const updated = await updateAdminProfile({
      full_name: values.full_name!,
      phone: values.phone!,
    })
    setFullName(updated.full_name!)
    setSaved(true)
  })
  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-5">
      {errors.form && <ErrorMessage>{errors.form}</ErrorMessage>}
      {saved && <SuccessMessage>Profile saved</SuccessMessage>}
      <TextField
        label="Full name"
        name="full_name"
        autoComplete="name"
        required
        minLength={2}
        maxLength={100}
        defaultValue={profile.full_name ?? ''}
        error={errors.fields.full_name}
      />
      <TextField
        label="Mobile number"
        name="phone"
        type="tel"
        autoComplete="tel"
        required
        maxLength={30}
        defaultValue={profile.phone}
        error={errors.fields.phone}
      />
      <SubmitButton busy={busy}>Save profile</SubmitButton>
    </form>
  )
}

function EmailForm({ email }: { email: string }) {
  const [current, setCurrent] = useState(email)
  const [saved, setSaved] = useState(false)
  const { errors, busy, onSubmit } = useForm(async (values) => {
    setSaved(false)
    const updated = await updateAdminLogin({
      email: values.email!,
      current_password: values.current_password!,
    })
    setCurrent(updated.email)
    setSaved(true)
  })
  return (
    <section className="mt-12">
      <h2 className="text-xl font-bold">Email for logging in</h2>
      <p className="mt-1 break-words text-neutral-600">
        Now it is {current}. Check the new one carefully, because you need it to log in.
      </p>
      {/* The key empties the form once the email has changed. */}
      <form key={current} onSubmit={onSubmit} className="mt-5 space-y-5">
        {errors.form && <ErrorMessage>{errors.form}</ErrorMessage>}
        {saved && <SuccessMessage>Email changed</SuccessMessage>}
        <TextField
          label="New email"
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          error={errors.fields.email}
        />
        <PasswordField
          label="Current password"
          name="current_password"
          autoComplete="current-password"
          required
          maxLength={128}
          error={errors.fields.current_password}
        />
        <SubmitButton busy={busy}>Change email</SubmitButton>
      </form>
    </section>
  )
}

function PasswordForm() {
  const [changes, setChanges] = useState(0)
  const { errors, busy, onSubmit } = useForm(async (values) => {
    if (values.new_password !== values.repeated) {
      throw new FieldProblem('repeated', 'This is not the same as the new password')
    }
    await updateAdminLogin({
      current_password: values.current_password!,
      new_password: values.new_password!,
    })
    setChanges((count) => count + 1)
  })
  return (
    <section className="mt-12">
      <h2 className="text-xl font-bold">Password</h2>
      <p className="mt-1 text-neutral-600">
        Changing it logs you out on every other phone and computer.
      </p>
      <form key={changes} onSubmit={onSubmit} className="mt-5 space-y-5">
        {errors.form && <ErrorMessage>{errors.form}</ErrorMessage>}
        {changes > 0 && <SuccessMessage>Password changed</SuccessMessage>}
        <PasswordField
          label="Current password"
          name="current_password"
          autoComplete="current-password"
          required
          maxLength={128}
          error={errors.fields.current_password}
        />
        <PasswordField
          label="New password"
          name="new_password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          hint="At least 8 characters"
          error={errors.fields.new_password}
        />
        <PasswordField
          label="New password again"
          name="repeated"
          autoComplete="new-password"
          required
          maxLength={128}
          error={errors.fields.repeated}
        />
        <SubmitButton busy={busy}>Change password</SubmitButton>
      </form>
    </section>
  )
}

function Administrators({ people }: { people: Person[] }) {
  return (
    <section className="mt-12">
      <h2 className="text-xl font-bold">Administrators</h2>
      <ul className="mt-3 divide-y divide-neutral-200 border-y border-neutral-200">
        {people.map((person) => (
          <li key={person.id} className="py-3 break-words">
            {person.full_name && <span className="block font-semibold">{person.full_name}</span>}
            {person.email}
          </li>
        ))}
      </ul>
    </section>
  )
}
