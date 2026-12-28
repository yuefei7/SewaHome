import { useEffect, useRef, useState } from 'react'
import {
  type AdminCategory,
  createCategory,
  deleteCategory,
  listAllCategories,
  removeCategoryImage,
  updateCategory,
  uploadCategoryImage,
} from '../../api/admin'
import { toFormErrors } from '../../api/errors'
import { CategoryImage } from '../../components/CategoryImage'
import {
  CheckboxField,
  ErrorMessage,
  FileButton,
  LoadError,
  Loading,
  secondaryButton,
  SubmitButton,
  TextField,
} from '../../components/ui'
import { fileProblem } from '../../lib/files'
import { useForm } from '../../lib/useForm'
import { useLoad } from '../../lib/useLoad'

export function CategoriesPage() {
  const { state, reload } = useLoad(listAllCategories)
  const [adding, setAdding] = useState(false)

  if (state.status === 'loading') return <Loading />
  if (state.status === 'error') return <LoadError onRetry={reload} />
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Service categories</h1>
        {!adding && (
          <button type="button" className={secondaryButton} onClick={() => setAdding(true)}>
            Add a category
          </button>
        )}
      </div>
      {adding && (
        <CategoryForm
          submitLabel="Add category"
          onSaved={() => {
            setAdding(false)
            reload()
          }}
          onCancel={() => setAdding(false)}
        />
      )}
      <ul className="mt-6 divide-y divide-neutral-200 border-y border-neutral-200">
        {state.data.map((category) => (
          <CategoryRow key={category.id} category={category} onChanged={reload} />
        ))}
      </ul>
      {state.data.length === 0 && (
        <p className="py-16 text-center text-neutral-600">No categories yet. Add the first one.</p>
      )}
    </div>
  )
}

function workersText(count: number) {
  if (count === 0) return 'No workers yet'
  return count === 1 ? '1 worker' : `${count} workers`
}

function CategoryRow({ category, onChanged }: { category: AdminCategory; onChanged: () => void }) {
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(undefined)
    try {
      await action()
      onChanged()
    } catch (failure) {
      setError(toFormErrors(failure).form)
      setBusy(false)
    }
  }

  if (editing) {
    return (
      <li className="pb-6">
        <CategoryForm
          category={category}
          submitLabel="Save changes"
          onSaved={onChanged}
          onCancel={() => setEditing(false)}
        />
      </li>
    )
  }
  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <CategoryImage category={category} className="max-w-28 rounded-lg" />
        <div className="min-w-60 flex-1">
          <h2 className="font-semibold">
            {category.name}
            {!category.is_active && (
              <span className="ml-2 font-normal text-neutral-600">(hidden)</span>
            )}
          </h2>
          <p className="text-neutral-600">{category.description}</p>
          <p className="text-sm text-neutral-600">
            {workersText(category.provider_count)}
            {category.is_care_service && ', care service'}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={secondaryButton} onClick={() => setEditing(true)}>
            Edit
          </button>
          <button
            type="button"
            className={secondaryButton}
            disabled={busy}
            onClick={() =>
              run(() => updateCategory(category.id, { is_active: !category.is_active }))
            }
          >
            {category.is_active ? 'Hide' : 'Show'}
          </button>
          {!category.is_active && category.provider_count === 0 && (
            <button
              type="button"
              className={`${secondaryButton} text-red-700`}
              disabled={busy}
              onClick={() => run(() => deleteCategory(category.id))}
            >
              Delete
            </button>
          )}
        </div>
      </div>
      {error && (
        <div className="mt-3">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}
    </li>
  )
}

function CategoryForm({
  category,
  submitLabel,
  onSaved,
  onCancel,
}: {
  category?: AdminCategory
  submitLabel: string
  onSaved: () => void
  onCancel: () => void
}) {
  // Kept from the first try, so that trying again after a refused picture does not add the
  // category twice.
  const id = useRef(category?.id)
  // What the picture will be after saving: a new file, none, or as it was.
  const [picture, setPicture] = useState<File | 'none' | 'same'>('same')
  const [preview, setPreview] = useState(category?.image_url ?? null)
  const [problem, setProblem] = useState<string>()
  const { errors, busy, onSubmit } = useForm(async (values, form) => {
    const data = {
      name: values.name!,
      description: values.description!,
      is_care_service: form.has('is_care_service'),
    }
    if (id.current) await updateCategory(id.current, data)
    else id.current = (await createCategory(data)).id
    if (picture === 'none') await removeCategoryImage(id.current)
    else if (picture !== 'same') await uploadCategoryImage(id.current, picture)
    onSaved()
  })

  // The browser keeps the chosen file in memory until its address is given back.
  useEffect(() => {
    if (preview?.startsWith('blob:')) return () => URL.revokeObjectURL(preview)
  }, [preview])

  function choose(file: File) {
    const found = fileProblem(file)
    setProblem(found)
    if (found) return
    setPicture(file)
    setPreview(URL.createObjectURL(file))
  }

  const pictureError = problem ?? errors.fields.file
  return (
    <form onSubmit={onSubmit} className="mt-6 max-w-xl space-y-5">
      {errors.form && <ErrorMessage>{errors.form}</ErrorMessage>}
      <TextField
        label="Name"
        name="name"
        required
        minLength={2}
        maxLength={60}
        defaultValue={category?.name}
        error={errors.fields.name}
      />
      <TextField
        label="Short description"
        name="description"
        maxLength={300}
        defaultValue={category?.description}
        error={errors.fields.description}
      />
      <div className="flex flex-wrap items-center gap-5">
        <CategoryImage
          category={{ slug: category?.slug ?? '', image_url: preview }}
          className="max-w-40 rounded-lg"
        />
        <div className="min-w-48 flex-1">
          <div className="flex flex-wrap gap-2">
            <FileButton busy={busy} onChoose={choose}>
              {preview ? 'Change picture' : 'Add a picture'}
            </FileButton>
            {preview && (
              <button
                type="button"
                className={secondaryButton}
                disabled={busy}
                onClick={() => {
                  setPicture(category?.image_url ? 'none' : 'same')
                  setPreview(null)
                  setProblem(undefined)
                }}
              >
                Remove
              </button>
            )}
          </div>
          <p className="mt-2 text-sm text-neutral-600">
            Customers see it when they choose a service. JPEG or PNG, up to 5 MB.
          </p>
          {pictureError && (
            <p role="alert" className="mt-1 text-sm text-red-700">
              {pictureError}
            </p>
          )}
        </div>
      </div>
      <CheckboxField
        name="is_care_service"
        defaultChecked={category?.is_care_service}
        label="Care for children or older people, which needs extra safety details"
      />
      <div className="flex gap-2">
        <div>
          <SubmitButton busy={busy}>{submitLabel}</SubmitButton>
        </div>
        <button type="button" className={secondaryButton} disabled={busy}
          // If only the picture was refused, the rest is saved and the list must show it.
          onClick={() => (id.current && errors.fields.file ? onSaved() : onCancel())}
        >
          Cancel
        </button>
      </div>
    </form>
  )
}
