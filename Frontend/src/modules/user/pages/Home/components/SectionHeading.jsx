import React from 'react';

/** The one heading style for Home sections. */
const SectionHeading = ({ title, onSeeAll, className = '' }) => (
  <div className={`flex items-center justify-between gap-3 mb-3 ${className}`}>
    <h2 className="text-title leading-snug font-bold text-[#0F172A]">{title}</h2>
    {onSeeAll && (
      <button
        type="button"
        onClick={onSeeAll}
        className="shrink-0 text-body font-semibold text-[#10AFA5] hover:opacity-80 transition-opacity"
      >
        See All
      </button>
    )}
  </div>
);

export default SectionHeading;
