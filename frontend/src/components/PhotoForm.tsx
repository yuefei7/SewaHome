import { useState } from 'react'
import { toFormErrors } from '../api/errors'
import { fileProblem } from '../lib/files'
import { Avatar } from './Avatar'
import { FileButton } from './ui'

/** Someone's own photo, saved as soon as they choose a file. */
export function PhotoForm({
  name,
  initial,
  upload,
  hint,
}: {
  name: string
  initial: string | null
  upload: (file: File) => Promise<{ photo_url: string | null }>
  hint: string
}) {
  const [photoUrl, setPhotoUrl] = useState(initial)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function save(file: File) {
    const problem = fileProblem(file)
    setError(problem)
    if (problem) return
    setBusy(true)
    try {
      setPhotoUrl((await upload(file)).photo_url)
    } catch (failure) {
      const { form, fields } = toFormErrors(failure)
      setError(form ?? fields.file)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-8 flex items-center gap-5">
      <Avatar name={name} photoUrl={photoUrl} size="large" />
      <div>
        <FileButton busy={busy} onChoose={(file) => void save(file)}>
          {photoUrl ? 'Change photo' : 'Add a photo'}
        </FileButton>
        <p className="mt-2 text-sm text-neutral-600">{hint} JPEG or PNG, up to 5 MB.</p>
        {error && (
          <p role="alert" className="mt-1 text-sm text-red-700">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}
