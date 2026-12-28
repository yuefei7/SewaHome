import {
  Baby,
  Brush,
  CookingPot,
  HandHeart,
  HandHelping,
  House,
  type LucideIcon,
  PawPrint,
  Shirt,
  SprayCan,
  Sprout,
  UtensilsCrossed,
} from 'lucide-react'
import type { Category } from '../api/services'

// For the services that the site starts with. Any other service gets the house.
const ICONS: Record<string, LucideIcon> = {
  'house-cleaning': Brush,
  'kitchen-cleaning': SprayCan,
  cooking: CookingPot,
  babysitting: Baby,
  'elderly-care': HandHeart,
  'laundry-and-ironing': Shirt,
  dishwashing: UtensilsCrossed,
  gardening: Sprout,
  'pet-care': PawPrint,
  'household-help': HandHelping,
}

/** The picture of a service, or a drawing if an administrator has not added one. */
export function CategoryImage({
  category,
  className = '',
}: {
  category: Pick<Category, 'slug' | 'image_url'>
  className?: string
}) {
  const shape = `aspect-4/3 w-full ${className}`
  // The service's name is always written beside it, so the picture itself says nothing new.
  if (category.image_url) {
    return <img src={category.image_url} alt="" loading="lazy" className={`${shape} object-cover`} />
  }
  const Icon = ICONS[category.slug] ?? House
  return (
    <span aria-hidden className={`${shape} grid place-items-center bg-lavender text-brand`}>
      <Icon className="size-1/3" strokeWidth={1.5} />
    </span>
  )
}
