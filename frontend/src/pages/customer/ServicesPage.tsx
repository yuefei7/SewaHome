import { useState } from 'react'
import { listCategories } from '../../api/services'
import { CategoryCards } from '../../components/CategoryCards'
import { LoadError, Loading, TextField } from '../../components/ui'
import { useLoad } from '../../lib/useLoad'

/** Where a signed-in customer starts looking for help. */
export function ServicesPage() {
  const { state, reload } = useLoad(listCategories)
  const [text, setText] = useState('')
  if (state.status === 'loading') return <Loading />
  if (state.status === 'error') return <LoadError onRetry={reload} />
  const wanted = text.trim().toLowerCase()
  const found = state.data.filter(({ name, description }) =>
    `${name} ${description}`.toLowerCase().includes(wanted),
  )
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">What do you need help with?</h1>
      <p className="mt-2 text-neutral-600">Choose a service to see the workers who do it.</p>
      <div className="mt-6 max-w-md">
        <TextField
          label="Find a service"
          type="search"
          value={text}
          placeholder="Such as cooking"
          onChange={(event) => setText(event.target.value)}
        />
      </div>
      {found.length > 0 ? (
        <CategoryCards categories={found} />
      ) : (
        <p role="status" className="py-16 text-center text-neutral-600">
          {wanted ? `No service matches “${text.trim()}”.` : 'No services yet.'}
        </p>
      )}
    </div>
  )
}
