import React from 'react';
import { FiSearch } from 'react-icons/fi';

const SearchBar = ({ onInputClick }) => {
  return (
    <div className="w-full relative cursor-pointer px-4 mt-1 mb-0" onClick={onInputClick}>
      <div className="w-full flex items-center bg-white border border-[#E5F3F2] rounded-full h-[48px] pl-5 pr-1.5 shadow-[0_4px_20px_rgba(16,175,165,0.05)] transition-transform active:scale-[0.98]">
        <div className="text-card text-[#64748B] font-medium truncate flex-1 mr-2">
          Search for <span className="text-[#F59E0B] font-bold">AC service</span> and repair...
        </div>
        <div className="w-9 h-9 rounded-full bg-[#10AFA5] flex items-center justify-center shrink-0 shadow-sm">
          <FiSearch className="w-[18px] h-[18px] text-white" strokeWidth={2.5} />
        </div>
      </div>
    </div>
  );
};

export default SearchBar;
