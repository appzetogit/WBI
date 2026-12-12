import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FiCheck, FiChevronDown, FiSearch } from 'react-icons/fi';
import Select from './Select';

const MENU_HEIGHT = 300;
const SEARCH_FROM = 8;

/**
 * Styled replacement for <Select>. options: [{ value, label, pinned }]; a pinned option stays
 * visible whatever is typed in the search box. onChange(value, searchText).
 * The menu is drawn on <body> so dialogs with hidden overflow can't cut it off.
 */
const DEFAULT_TRIGGER = 'w-full px-3 py-2 text-sm text-left bg-white border border-gray-300 rounded-lg hover:border-gray-400 focus:outline-none focus:ring-2 focus:ring-teal-500';

const Dropdown = ({ value, options, onChange, placeholder = 'Select', disabled, label, multiple, triggerClassName = DEFAULT_TRIGGER, triggerProps }) => {
  const [place, setPlace] = useState(null); // open when set
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const trigger = useRef(null);
  const menu = useRef(null);
  const open = !!place;

  const searchable = options.length > SEARCH_FROM;
  const text = query.trim().toLowerCase();
  const shown = options.filter((o) => o.pinned || !text || o.label.toLowerCase().includes(text));
  const isChosen = (o) => (multiple ? value.includes(o.value) : o.value === value);
  const chosen = options.filter(isChosen);
  const summary = chosen.length > 2 ? `${chosen.length} selected` : chosen.map((o) => o.label).join(', ');

  const show = () => {
    const r = trigger.current.getBoundingClientRect();
    const up = window.innerHeight - r.bottom < MENU_HEIGHT && r.top > window.innerHeight - r.bottom;
    setPlace({ left: r.left, width: r.width, ...(up ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }) });
    setQuery('');
    setActive(Math.max(0, options.findIndex(isChosen)));
  };
  const close = (refocus) => {
    setPlace(null);
    if (refocus) trigger.current?.focus();
  };
  const choose = (option) => {
    if (!option || option.disabled) return;
    if (!multiple) close(true);
    onChange(option.value, query.trim());
  };

  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => { if (!menu.current?.contains(e.target) && !trigger.current?.contains(e.target)) setPlace(null); };
    const moved = (e) => { if (!menu.current?.contains(e.target)) setPlace(null); };
    document.addEventListener('mousedown', outside);
    window.addEventListener('scroll', moved, true);
    window.addEventListener('resize', moved);
    return () => {
      document.removeEventListener('mousedown', outside);
      window.removeEventListener('scroll', moved, true);
      window.removeEventListener('resize', moved);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (open) (menu.current?.querySelector('input') || menu.current)?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (open) menu.current?.querySelector('[data-active="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [open, active]);

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (shown.length ? (i + step + shown.length) % shown.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(shown[active]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === 'Tab') {
      close(true);
    }
  };

  return (
    <>
      <button
        {...triggerProps}
        ref={trigger}
        type="button"
        disabled={disabled}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => { triggerProps?.onClick?.(e); if (open) close(); else show(); }}
        onKeyDown={(e) => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); show(); } }}
        className={`${triggerClassName} inline-flex items-center justify-between gap-2 min-w-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed`}
      >
        <span className="truncate">{summary || placeholder}</span>
        <FiChevronDown className={`shrink-0 opacity-50 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && createPortal(
        // Clicks must not reach whatever the dropdown sits in (table rows, dialog backdrops)
        <div ref={menu} tabIndex={-1} onKeyDown={onKeyDown} onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()} style={{ ...place, minWidth: Math.max(place.width, 180), width: 'max-content', maxWidth: 'min(90vw, 420px)', left: Math.min(place.left, window.innerWidth - Math.max(place.width, 260) - 8) }} className="fixed z-[100001] bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden focus:outline-none">
          {searchable && (
            <div className="flex items-center gap-2 px-3 border-b border-gray-100">
              <FiSearch className="shrink-0 text-gray-400" />
              <input value={query} onChange={(e) => { setQuery(e.target.value); setActive(0); }} placeholder="Search…" aria-label="Search options" className="w-full py-2.5 text-sm focus:outline-none" />
            </div>
          )}
          <ul role="listbox" aria-label={label} aria-multiselectable={multiple || undefined} className="max-h-60 overflow-y-auto py-1">
            {shown.map((o, i) => (
              <React.Fragment key={`${o.value}-${i}`}>
                {o.group && o.group !== shown[i - 1]?.group && <li role="presentation" className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase text-gray-400">{o.group}</li>}
                <li
                  role="option"
                  aria-selected={isChosen(o)}
                  aria-disabled={o.disabled || undefined}
                  data-active={i === active}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(o)}
                  className={`flex items-center justify-between gap-3 px-3 py-2 text-sm text-left ${o.disabled ? 'text-gray-300 cursor-not-allowed' : 'cursor-pointer'} ${i === active && !o.disabled ? 'bg-teal-50' : ''} ${isChosen(o) ? 'font-semibold text-teal-700' : o.disabled ? '' : 'text-gray-700'}`}
                >
                  <span className="truncate">{o.label}</span>
                  {isChosen(o) && <FiCheck className="shrink-0" />}
                </li>
              </React.Fragment>
            ))}
            {!shown.length && <li className="px-3 py-2 text-sm text-gray-400">No matches</li>}
          </ul>
        </div>,
        document.body
      )}
    </>
  );
};

export default Dropdown;
