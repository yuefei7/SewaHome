import type { NewAddress } from '../api/addresses'
import { DISTRICTS, type District } from '../api/auth'
import { SelectField, TextField } from './ui'

/** What was typed into the fields below, ready to be saved. */
export const toAddress = (values: Record<string, string>): NewAddress => ({
  district: values.district as District,
  municipality: values.municipality!,
  ward_no: Number(values.ward_no),
  tole: values.tole!,
  landmark: values.landmark!,
})

export function AddressFields({
  errors,
  defaultDistrict,
}: {
  errors: Record<string, string>
  defaultDistrict?: District
}) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <SelectField
        label="District"
        name="district"
        defaultValue={defaultDistrict}
        error={errors.district}
      >
        {DISTRICTS.map((district) => (
          <option key={district}>{district}</option>
        ))}
      </SelectField>
      <TextField
        label="Municipality"
        name="municipality"
        required
        minLength={2}
        maxLength={60}
        error={errors.municipality}
      />
      <TextField
        label="Ward number"
        name="ward_no"
        type="number"
        required
        min={1}
        max={32}
        error={errors.ward_no}
      />
      <TextField
        label="Tole or street"
        name="tole"
        required
        minLength={2}
        maxLength={100}
        error={errors.tole}
      />
      <div className="sm:col-span-2">
        <TextField
          label="Landmark (optional)"
          name="landmark"
          maxLength={200}
          hint="Something nearby that is easy to find"
          error={errors.landmark}
        />
      </div>
    </div>
  )
}
