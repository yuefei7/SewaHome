import { useState } from 'react'
import { FieldProblem } from '../api/errors'
import type { LoginChange } from '../api/profiles'
import { useForm } from '../lib/useForm'
import { ErrorMessage, PasswordField, SubmitButton, SuccessMessage, TextField } from './ui'

type ChangeLogin = (changes: LoginChange) => Promise<{ email: string }>

/** Shows the email for logging in, and changes it. */
export function EmailForm({ email, change }: { email: string; change: ChangeLogin }) {
  const [current, setCurrent] = useState(email)
  const [saved, setSaved] = useState(false)
  const { errors, busy, onSubmit } = useForm(async (values) => {
    setSaved(false)
    const updated = await change({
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

export function PasswordForm({ change }: { change: ChangeLogin }) {
  const [changes, setChanges] = useState(0)
  const { errors, busy, onSubmit } = useForm(async (values) => {
    if (values.new_password !== values.repeated) {
      throw new FieldProblem('repeated', 'This is not the same as the new password')
    }
    await change({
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
