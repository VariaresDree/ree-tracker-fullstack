// The search box in Units and tools, in Practice's converter and on the Library's front page.
import { FormField, Input } from '../../components/ui';
import { Search } from '../../components/ui/icons';

export default function SearchField({ label, placeholder, value, onChange }) {
  return (
    <FormField label={label}>
      {(field) => (
        <div className="relative">
          <Search size={15} strokeWidth={1.75} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
          <Input {...field} type="search" className="pl-9" value={value} placeholder={placeholder} autoComplete="off" onChange={(e) => onChange(e.target.value)} />
        </div>
      )}
    </FormField>
  );
}
