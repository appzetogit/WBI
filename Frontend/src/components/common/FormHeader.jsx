import React from 'react';
import { useNavigate } from 'react-router-dom';
import { FiChevronLeft } from 'react-icons/fi';

const FormHeader = ({ title, subtitle }) => {
  const navigate = useNavigate();
  return (
    <>
      <header className="sticky top-0 z-40 bg-white border-b border-slate-100 h-14 px-4 flex items-center gap-2">
        <button type="button" onClick={() => navigate(-1)} aria-label="Back" className="p-2 -ml-2 text-[#0F172A]">
          <FiChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-title font-bold text-[#0F172A] truncate">{title}</h1>
      </header>
      {subtitle && <p className="px-4 pt-3 text-body text-slate-500">{subtitle}</p>}
    </>
  );
};

export default FormHeader;
