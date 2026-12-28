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
import { useAuth } from '../../auth/AuthContext'
import { EmailForm, PasswordForm } from '../../components/LoginForms'
import { PhotoForm } from '../../components/PhotoForm'
import {
  ErrorMessage,
  LoadError,
  Loading,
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
      <EmailForm email={profile.email} change={updateAdminLogin} />
      <PasswordForm change={updateAdminLogin} />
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
