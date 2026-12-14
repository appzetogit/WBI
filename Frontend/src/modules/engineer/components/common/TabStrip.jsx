import React from 'react';

/** Equal-width tabs that always fit the screen. A tab with a `count` shows it above the label. */
const TabStrip = ({ tabs, active, onChange }) => (
  <div className="flex bg-white border-b border-gray-100">
    {tabs.map((tab) => (
      <button
        key={tab.id}
        type="button"
        onClick={() => onChange(tab.id)}
        className={`flex-1 min-w-0 py-2 relative text-center ${active === tab.id ? 'text-teal-600' : 'text-gray-500'}`}
      >
        {tab.count !== undefined && <span className="block text-card font-bold leading-tight">{tab.count}</span>}
        <span className="block text-caption font-semibold truncate">{tab.label}</span>
        {active === tab.id && <span className="absolute bottom-0 inset-x-2 h-[3px] bg-teal-600 rounded-t-full" />}
      </button>
    ))}
  </div>
);

export default TabStrip;
