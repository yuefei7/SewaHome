import {
  Activity,
  BadgeCheck,
  CalendarDays,
  ChartNoAxesColumn,
  ChevronDown,
  CircleUser,
  CreditCard,
  FileText,
  Flag,
  LayoutGrid,
  type LucideIcon,
  Star,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'

interface Item {
  to: string
  label: string
  icon: LucideIcon
}

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: 'Overview',
    items: [
      { to: '/admin', label: 'Dashboard', icon: ChartNoAxesColumn },
      { to: '/admin/bookings', label: 'Bookings', icon: CalendarDays },
    ],
  },
  {
    title: 'People',
    items: [
      { to: '/admin/customers', label: 'Customers', icon: Users },
      { to: '/admin/workers', label: 'Service providers', icon: Wrench },
      { to: '/admin/verifications', label: 'ID checks', icon: BadgeCheck },
    ],
  },
  {
    title: 'Services and feedback',
    items: [
      { to: '/admin/services', label: 'Service categories', icon: LayoutGrid },
      { to: '/admin/reviews', label: 'Reviews', icon: Star },
      { to: '/admin/complaints', label: 'Reported problems', icon: Flag },
    ],
  },
  {
    title: 'Money and reports',
    items: [
      { to: '/admin/revenue', label: 'Revenue', icon: Wallet },
      { to: '/admin/payments', label: 'Payments', icon: CreditCard },
      { to: '/admin/reports', label: 'Monthly reports', icon: FileText },
    ],
  },
  {
    title: 'You',
    items: [
      { to: '/admin/profile', label: 'My profile', icon: CircleUser },
      { to: '/admin/activity', label: 'Activity', icon: Activity },
    ],
  },
]

const ITEMS = GROUPS.flatMap(({ items }) => items)

/** The administrator's pages, with a menu beside them, or above them on a phone. */
export function AdminLayout() {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [pathname])
  const current = ITEMS.find(({ to }) => to === pathname)

  return (
    <div className="mx-auto flex w-full max-w-[88rem] flex-1 flex-col lg:flex-row">
      <nav
        aria-label="Administration"
        className="border-b border-neutral-200 lg:w-64 lg:shrink-0 lg:border-r lg:border-b-0 lg:py-8 print:hidden"
      >
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 font-semibold -outline-offset-2 sm:px-6 lg:hidden"
        >
          <span>
            Menu
            {current && <span className="font-normal text-neutral-600">: {current.label}</span>}
          </span>
          <ChevronDown
            className={`size-5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
            aria-hidden
          />
        </button>
        <div className={`${open ? '' : 'hidden'} space-y-5 px-3 pb-5 lg:sticky lg:top-8 lg:block`}>
          {GROUPS.map(({ title, items }) => (
            <div key={title}>
              <p className="px-3 text-sm text-neutral-600">{title}</p>
              <ul className="mt-1">
                {items.map(({ to, label, icon: Icon }) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      end={to === '/admin'}
                      className="flex items-center gap-3 rounded-lg px-3 py-2 font-semibold text-neutral-700 -outline-offset-2 hover:bg-neutral-100 aria-[current=page]:bg-lavender aria-[current=page]:text-brand-dark"
                    >
                      <Icon className="size-5 shrink-0" aria-hidden />
                      {label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </nav>
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  )
}
