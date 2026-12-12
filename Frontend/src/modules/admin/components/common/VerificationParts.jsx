import { Badge } from '../../pages/ControlCenter/ui';
import { words } from '../../utils/words';

const TONES = {
  verified: 'green', admin_approved: 'green', not_found: 'amber', inactive_company: 'amber',
  failed: 'red', admin_rejected: 'red', cancelled_gst: 'red', suspended_gst: 'red'
};

export const Status = ({ value }) => <Badge tone={TONES[value] || 'gray'}>{words(value)}</Badge>;

/** Label / value pairs for the plain fields of a provider profile. */
export const Fields = ({ data }) => (
  <dl className="space-y-2">
    {Object.entries(data || {}).filter(([, v]) => v && typeof v !== 'object').map(([k, v]) => (
      <div key={k}>
        <dt className="text-[10px] uppercase text-gray-400 font-bold">{words(k)}</dt>
        <dd className="text-gray-800 break-words">{String(v)}</dd>
      </div>
    ))}
  </dl>
);

/**
 * A verification log: status filter, search, paged table and the chosen record.
 * config: { title, url, searchKey, searchLabel, statuses, columns, name(row), extra(record),
 *           recheck, override (label), exportName }
 */
