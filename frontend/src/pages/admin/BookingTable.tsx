import type { AdminBooking } from '../../api/admin'
import { formatDay, formatRupees, formatTime } from '../../lib/format'
import { StatusBadge } from '../bookings/StatusBadge'

export function BookingTable({ bookings }: { bookings: AdminBooking[] }) {
  return (
    <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Booking list">
      <table className="w-full text-left whitespace-nowrap">
        <thead className="border-b border-neutral-300 text-sm text-neutral-600">
          <tr>
            {['Job time', 'Service', 'Customer', 'Worker', 'District', 'Price', 'Status'].map(
              (heading) => (
                <th key={heading} scope="col" className="py-3 pr-6 font-semibold">
                  {heading}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-200">
          {bookings.map((booking) => (
            <tr key={booking.id}>
              <td className="py-3.5 pr-6 tabular-nums">
                {formatDay(booking.start)}
                <span className="block text-sm text-neutral-600">
                  {formatTime(booking.start)} to {formatTime(booking.end)}
                </span>
              </td>
              <td className="py-3.5 pr-6">{booking.service}</td>
              <td className="py-3.5 pr-6">{booking.customer_name}</td>
              <td className="py-3.5 pr-6">{booking.provider_name}</td>
              <td className="py-3.5 pr-6">{booking.district}</td>
              <td className="py-3.5 pr-6 font-semibold tabular-nums">
                {formatRupees(booking.price_paisa)}
              </td>
              <td className="py-3.5 pr-6">
                <StatusBadge status={booking.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
