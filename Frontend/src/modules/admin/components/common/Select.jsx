import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Dropdown from './Dropdown';

// Classes that position the control go on the wrapper; the rest style the button
const LAYOUT = /^(w-|min-w-|max-w-|flex-(1|auto|none|initial)$|shrink|grow|basis-|col-span-|self-|justify-self-|order-|-?m[trblxy]?-|hidden$|block$|inline-block$)/;
const BARE = 'px-3 py-2 text-sm bg-white border border-gray-300 rounded-lg';

const split = (className) => {
  const layout = [];
  const look = [];
  className.split(/\s+/).filter(Boolean).forEach((c) => (LAYOUT.test(c.split(':').pop().replace(/^!/, '')) ? layout : look).push(c));
  return { layout, look: look.filter((c) => c !== 'appearance-none') };
};

const read = (el) => ({
  value: el.multiple ? Array.from(el.selectedOptions, (o) => o.value) : el.value,
  options: Array.from(el.options, (o) => ({
    value: o.value,
    label: o.textContent,
    disabled: o.disabled,
    group: o.parentElement.tagName === 'OPTGROUP' ? o.parentElement.label : undefined
  }))
});

/**
 * Drop-in for <select>: same props and <option> children, drawn with our own menu.
 * A hidden native <select> keeps the value, so onChange(event), name/FormData and
 * `required` behave exactly as before.
 */
const Select = ({ children, className = '', id, title, onClick, autoFocus, 'aria-label': ariaLabel, ...props }) => {
  const native = useRef(null);
  const [view, setView] = useState({ value: props.multiple ? [] : '', options: [] });

  const sync = () => {
    if (!native.current) return;
    const next = read(native.current);
    setView((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  };
  useLayoutEffect(sync);

  useEffect(() => {
    const form = native.current?.form;
    if (!form) return undefined;
    const onReset = () => setTimeout(sync);
    form.addEventListener('reset', onReset);
    return () => form.removeEventListener('reset', onReset);
  }, []);

  const pick = (value) => {
    const el = native.current;
    if (props.multiple) {
      const option = Array.from(el.options).find((o) => o.value === value);
      option.selected = !option.selected;
    } else {
      if (el.value === value) return;
      // the prototype setter lets React notice the change and fire onChange
      Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set.call(el, value);
    }
    el.dispatchEvent(new window.Event('change', { bubbles: true }));
    sync();
  };

  const { layout, look } = split(className);
  const sized = layout.some((c) => /^(w-|flex-|grow|basis-|block$)/.test(c.split(':').pop().replace(/^!/, '')));

  return (
    <span className={`relative ${sized ? 'flex' : 'inline-flex'} ${layout.join(' ')}`}>
      <Dropdown
        label={ariaLabel || title}
        value={view.value}
        options={view.options}
        multiple={props.multiple}
        disabled={props.disabled}
        onChange={pick}
        triggerClassName={`w-full text-left focus-visible:ring-2 focus-visible:ring-teal-500 ${look.length ? look.join(' ') : BARE}`}
        triggerProps={{ id, title, onClick, autoFocus }}
      />
      {/* after the button, so a wrapping <label> points at the button */}
      <select {...props} ref={native} tabIndex={-1} aria-hidden="true" className="absolute inset-0 w-full h-full opacity-0 pointer-events-none">
        {children}
      </select>
    </span>
  );
};

export default Select;
