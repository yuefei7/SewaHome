import { Link } from 'react-router'
import type { Category } from '../api/services'
import { CategoryImage } from './CategoryImage'

/** Services as pictures. Each one opens the workers who do it. */
export function CategoryCards({ categories }: { categories: Category[] }) {
  return (
    <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4">
      {categories.map((category) => (
        <li key={category.id} className="group relative">
          <CategoryImage category={category} className="rounded-lg" />
          <h3 className="mt-3 text-lg leading-snug font-semibold break-words group-hover:text-brand">
            {/* The link covers the whole card. */}
            <Link
              to={`/workers?category=${category.slug}`}
              className="after:absolute after:inset-0 after:rounded-lg"
            >
              {category.name}
            </Link>
          </h3>
          <p className="mt-0.5 text-sm break-words text-neutral-600 sm:text-base">
            {category.description}
          </p>
        </li>
      ))}
    </ul>
  )
}
