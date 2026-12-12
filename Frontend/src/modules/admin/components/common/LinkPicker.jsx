import Select from './Select';
import { itemPath, parseItemPath } from '../../../../utils/bannerLink';
import { ALL_SERVICES, TARGET_NAMES } from '../../hooks/useLinkTargets';

const FIELD = 'w-full border border-gray-300 rounded-lg px-3 py-2';
const LABEL = 'block text-sm font-medium text-gray-700 mb-1';
const VALUE_LABELS = { service: 'Service', category: 'Category', external: 'Website address', path: 'Page path' };

/**
 * Chooses where a tap leads. value and onChange use { redirectType, redirectValue }.
 * `links` comes from useLinkTargets. `allowPath` adds a box for any other page.
 */
const LinkPicker = ({ value, onChange, links, allowPath = false, label = 'Redirect Type' }) => {
  const { redirectType: type, redirectValue } = value;
  const { targets, items } = links;
  const isAll = redirectValue === ALL_SERVICES;
  // A link can open a whole service, or one priced item inside it
  const linked = parseItemPath(redirectValue);
  const serviceSlug = linked ? linked.slug : redirectValue;
  const set = (redirectType, next = '') => onChange({ redirectType, redirectValue: next });
  const list = targets[type];
  const selected = type === 'service' ? serviceSlug : redirectValue;

  return (
    <div className="grid grid-cols-2 gap-4">
      <div>
        <label className={LABEL}>{label}</label>
        <Select
          value={isAll ? 'all' : type}
          // "All services" is saved as a service link that points at the whole list
          onChange={(e) => (e.target.value === 'all' ? set('service', ALL_SERVICES) : set(e.target.value))}
          className={FIELD}
        >
          <option value="none">No Redirect (Display Only)</option>
          <option value="all">All Services (nothing particular)</option>
          <option value="service">Specific Service</option>
          <option value="category">Category</option>
          <option value="external">External Link</option>
          {allowPath && <option value="path">Other page</option>}
        </Select>
      </div>

      {type !== 'none' && !isAll && (
        <div>
          <label className={LABEL}>{VALUE_LABELS[type]}</label>
          {list ? (
            <Select value={selected} onChange={(e) => set(type, e.target.value)} className={FIELD}>
              <option value="">Choose a {TARGET_NAMES[type]}</option>
              {redirectValue && !linked && !list.some((x) => x.slug === redirectValue) && (
                <option value={redirectValue}>Saved value: {redirectValue}</option>
              )}
              {list.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}
            </Select>
          ) : (
            <input
              type="text"
              value={redirectValue}
              onChange={(e) => set(type, e.target.value)}
              className={FIELD}
              placeholder={type === 'external' ? 'https://example.com' : type === 'path' ? '/user/my-bookings' : `${TARGET_NAMES[type]} slug`}
            />
          )}
        </div>
      )}

      {type === 'service' && items[serviceSlug]?.length > 0 && (
        <div className="col-span-2">
          <label className={LABEL}>Item (optional)</label>
          <Select
            value={linked?.itemId || ''}
            onChange={(e) => set(type, e.target.value ? itemPath(serviceSlug, e.target.value) : serviceSlug)}
            className={FIELD}
          >
            <option value="">The whole service</option>
            {items[serviceSlug].map((x) => <option key={x.subServiceId} value={x.subServiceId}>{x.name} (₹{x.price})</option>)}
          </Select>
        </div>
      )}
    </div>
  );
};

export default LinkPicker;
