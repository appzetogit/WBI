import React from 'react';
import { FiCheck } from 'react-icons/fi';

const STEPS = ['Service', 'Address & time', 'Review', 'Payment'];
export const CART_STEPS = ['Service', 'Checkout', 'Payment'];

/** Progress through a one-time booking. `current` counts from 0. */
const BookingSteps = ({ current, steps = STEPS }) => (
  <ol className="flex items-start px-2 py-3" aria-label="Booking progress">
    {steps.map((label, index) => {
      const done = index < current;
      const active = index === current;
      return (
        <li key={label} className="flex-1 relative flex flex-col items-center gap-1" aria-current={active ? 'step' : undefined}>
          {index > 0 && (
            <span className={`absolute top-3 right-1/2 w-full h-0.5 -mt-px ${index <= current ? 'bg-[#10AFA5]' : 'bg-slate-200'}`} />
          )}
          <span className={`relative z-[1] w-6 h-6 rounded-full flex items-center justify-center text-caption font-bold ${done || active ? 'bg-[#10AFA5] text-white' : 'bg-white border border-slate-200 text-slate-400'}`}>
            {done ? <FiCheck className="w-3.5 h-3.5" /> : index + 1}
          </span>
          <span className={`text-caption text-center whitespace-nowrap ${active ? 'font-bold text-[#0F172A]' : 'text-slate-500'}`}>{label}</span>
        </li>
      );
    })}
  </ol>
);

export default BookingSteps;
