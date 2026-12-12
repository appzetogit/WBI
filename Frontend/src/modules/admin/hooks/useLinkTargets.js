import { useState, useEffect } from 'react';
import api from '../../../services/api';
import { bannerLink, parseItemPath } from '../../../utils/bannerLink';

export const ALL_SERVICES = '/user/services';
export const TARGET_NAMES = { service: 'service', category: 'category' };

/**
 * The services, categories and priced items a link can point at.
 * `values` are redirect values already in use, so their items get loaded.
 * A list is null when it could not be loaded.
 */
const useLinkTargets = (values) => {
  const [targets, setTargets] = useState({ service: null, category: null });
  const [items, setItems] = useState({}); // priced items, by service slug

  useEffect(() => {
    const load = async (type, url, usable) => {
      try {
        const res = await api.get(url);
        const list = (res.data.data || []).filter((x) => x.slug && usable(x)).map((x) => ({ id: x._id, slug: x.slug, name: x.name }));
        setTargets((prev) => ({ ...prev, [type]: list }));
      } catch {
        // The picker falls back to a text box
      }
    };
    load('service', '/admin/one-time-services', (s) => s.isActive);
    load('category', '/admin/service-categories', (c) => c.isActive && c.showOnApp);
  }, []);

  const wanted = [...new Set(values.map((v) => parseItemPath(v)?.slug || v).filter(Boolean))].join('|');

  useEffect(() => {
    wanted.split('|').forEach(async (slug) => {
      const service = targets.service?.find((x) => x.slug === slug);
      if (!service || items[slug]) return;
      try {
        const res = await api.get(`/one-time-services/${service.id}/sub-services`);
        setItems((prev) => ({ ...prev, [slug]: res.data.data || [] }));
      } catch {
        // No item box for this service
      }
    });
  }, [wanted, targets.service, items]);

  /** A sentence saying where a link goes. */
  const describe = (link) => {
    const url = bannerLink(link);
    if (!url) return { text: 'Does nothing when tapped' };
    const value = link.redirectValue.trim();
    if (value === ALL_SERVICES) return { text: 'Opens: All services' };
    const target = parseItemPath(value);
    if (target) {
      const service = targets.service?.find((x) => x.slug === target.slug);
      const item = items[target.slug]?.find((x) => x.subServiceId === target.itemId);
      if (item) return { text: `Opens: ${service?.name} → ${item.name}` };
      if (items[target.slug]) return { text: `Item no longer offered by ${service?.name}`, broken: true };
      return { text: `Opens: ${service?.name || target.slug}` };
    }
    const list = targets[link.redirectType];
    if (list && !value.startsWith('/') && !/^https?:/i.test(value)) {
      const found = list.find((x) => x.slug === value);
      return found ? { text: `Opens: ${found.name}` } : { text: `No such ${TARGET_NAMES[link.redirectType]}: ${value}`, broken: true };
    }
    return { text: `Opens: ${url.external || url.path}` };
  };

  return { targets, items, describe };
};

export default useLinkTargets;
