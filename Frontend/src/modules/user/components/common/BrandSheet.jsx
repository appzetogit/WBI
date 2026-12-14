import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FiCheck, FiSearch, FiX } from 'react-icons/fi';

// The brand picker used both at the start of a booking and at checkout
const BrandSheet = ({ open, brands, selectedId, onSelect, onClose }) => {
  const [search, setSearch] = useState('');
  const found = brands.filter((b) => b.brandName.toLowerCase().includes(search.toLowerCase()));
  const close = () => {
    setSearch('');
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/40 backdrop-blur-xs"
            onClick={close}
          />
          <motion.div
            initial={{ translateY: '100%' }}
            animate={{ translateY: '0%' }}
            exit={{ translateY: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 220 }}
            role="dialog"
            aria-label="Select brand"
            className="relative bg-white rounded-t-3xl w-full max-w-[480px] h-[70vh] flex flex-col shadow-2xl z-10"
          >
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-title font-bold text-[#0F172A]">Select brand</h3>
              <button
                type="button"
                onClick={close}
                aria-label="Close"
                className="p-2 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-50 transition-colors"
              >
                <FiX size={18} />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-gray-100">
              <div className="relative">
                <input
                  type="text"
                  placeholder="Search brands..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 bg-gray-50 border border-gray-100 focus:border-[#10AFA5] rounded-xl text-body font-semibold outline-none transition-all"
                />
                <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
              </div>
            </div>

            {/* Others is always last */}
            <div className="flex-1 overflow-y-auto px-3 py-2">
              {[...found, { _id: 'other', brandName: 'Others' }].map((br) => {
                const isSelected = selectedId === br._id;
                return (
                  <button
                    type="button"
                    key={br._id}
                    aria-pressed={isSelected}
                    onClick={() => {
                      onSelect(br);
                      close();
                    }}
                    className={`w-full h-12 px-3 rounded-xl flex items-center gap-3 text-left transition-colors ${
                      isSelected ? 'bg-[#F0FDFA]' : 'hover:bg-gray-50'
                    }`}
                  >
                    {br.logo && <img src={br.logo} alt="" className="h-5 w-5 object-contain" />}
                    <span className={`flex-1 truncate text-card ${isSelected ? 'font-bold text-[#10AFA5]' : 'font-medium text-[#0F172A]'}`}>
                      {br.brandName}
                    </span>
                    {isSelected && <FiCheck className="w-4 h-4 text-[#10AFA5]" />}
                  </button>
                );
              })}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default BrandSheet;
