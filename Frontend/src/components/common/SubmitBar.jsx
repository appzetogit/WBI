import React, { useLayoutEffect, useRef, useState } from 'react';

// Submit button pinned to the bottom, grey until the required fields are filled.
// Inside a <form> it counts them itself; pass `missing` to count them elsewhere, or
// `extra` for what the browser cannot see, such as an empty tick-box group.
const SubmitBar = ({ missing, extra = 0, busy = false, label = 'Submit enquiry' }) => {
  const marker = useRef(null);
  const [counted, setCounted] = useState(0);
  const left = (missing ?? counted) + extra;

  // Runs after every render: the fields are controlled, so typing re-renders the form
  useLayoutEffect(() => {
    if (missing !== undefined) return;
    const form = marker.current.closest('form');
    const empty = new Set(
      [...form.elements]
        .filter((el) => el.required && el.willValidate && !el.validity.valid)
        .map((el) => el.name || el)
    );
    setCounted(empty.size);
  });

  return (
    <div ref={marker} className="h-24">
      <div className="fixed bottom-0 left-0 right-0 max-w-[480px] mx-auto z-40 bg-white border-t border-slate-100 px-4 pt-2 pb-[calc(12px+env(safe-area-inset-bottom))]">
        {left > 0 && (
          <p className="text-caption text-slate-500 text-center mb-1.5">
            {left} required {left === 1 ? 'field' : 'fields'} left
          </p>
        )}
        <button
          type="submit"
          disabled={left > 0 || busy}
          className={`w-full h-12 rounded-2xl text-card font-bold flex items-center justify-center gap-2 ${
            left > 0 || busy
              ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
              : 'bg-[#10AFA5] text-white shadow-md shadow-[#10AFA5]/15 active:scale-[0.98]'
          }`}
        >
          {busy ? (
            <>
              <span className="w-4 h-4 border-2 border-slate-400 border-t-transparent rounded-full animate-spin" />
              Submitting…
            </>
          ) : label}
        </button>
      </div>
    </div>
  );
};

export default SubmitBar;
