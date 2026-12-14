import React, { useEffect, useRef, useState } from 'react';
import { FiCheck, FiChevronDown } from 'react-icons/fi';

// Drop-in replacement for <select>: same props and <option> children, but the
// list is drawn by us instead of by the browser.
const Select = ({ name, value, onChange, required, disabled, className = '', valueClassName = 'text-[#0F172A]', listClassName = 'left-0 right-0', children }) => {
  const [open, setOpen] = useState(false);
  const [upwards, setUpwards] = useState(false);
  const box = useRef(null);

  const options = React.Children.toArray(children).map((option) => ({
    value: String(option.props.value ?? option.props.children),
    label: option.props.children
  }));
  const placeholder = options.find((o) => o.value === '')?.label;
  const selected = options.find((o) => o.value !== '' && o.value === String(value ?? ''));

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (e.key === 'Escape' || (e.type === 'pointerdown' && !box.current.contains(e.target))) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const toggle = () => {
    // Open above the field when the pinned button leaves no room below it
    const rect = box.current.getBoundingClientRect();
    const below = window.innerHeight - rect.bottom - 100;
    setUpwards(below < 240 && rect.top > below);
    setOpen((current) => !current);
  };

  const pick = (next) => {
    setOpen(false);
    onChange?.({ target: { name, value: next, type: 'select-one' } });
  };

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={toggle}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`${className} flex items-center justify-between gap-2 text-left disabled:opacity-60`}
      >
        <span className={`truncate ${selected ? valueClassName : 'text-slate-400'}`}>
          {selected?.label || placeholder || 'Select'}
        </span>
        <FiChevronDown className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {/* Lets the form's own "required" check still work */}
      <input
        tabIndex={-1}
        aria-hidden="true"
        name={name}
        value={selected ? selected.value : ''}
        onChange={() => {}}
        required={required}
        className="absolute bottom-0 left-1/2 w-px h-px opacity-0 pointer-events-none"
      />

      {open && (
        <ul
          role="listbox"
          className={`absolute ${listClassName} z-30 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl ${upwards ? 'bottom-full mb-1' : 'top-full mt-1'}`}
        >
          {options.filter((o) => o.value !== '').map((o) => (
            <li key={o.value}>
              <button
                type="button"
                role="option"
                aria-selected={o === selected}
                onClick={() => pick(o.value)}
                className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left text-card ${o === selected ? 'bg-[#10AFA5]/10 font-bold text-[#0A8D84]' : 'text-slate-700'}`}
              >
                {o.label}
                {o === selected && <FiCheck className="w-4 h-4 shrink-0" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default Select;
