import React from 'react';
import { FiArrowLeft } from 'react-icons/fi';

/**
 * Title bar shared by the engineer screens. `onBack` adds a back arrow (for
 * screens that are not bottom tabs); `action` is an optional button on the right.
 */
const PageHeader = ({ title, action, onBack }) => (
  <header className="h-14 px-4 flex items-center gap-3 bg-white border-b border-gray-100">
    {onBack && (
      <button type="button" aria-label="Back" onClick={onBack} className="-ml-1.5 p-1.5 text-gray-700">
        <FiArrowLeft className="w-5 h-5" />
      </button>
    )}
    <h1 className="flex-1 text-title font-bold text-gray-900 truncate">{title}</h1>
    {action}
  </header>
);

export default PageHeader;
