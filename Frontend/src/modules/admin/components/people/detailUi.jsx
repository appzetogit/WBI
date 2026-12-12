import React from 'react';
import { FiCheck, FiDownload, FiExternalLink, FiEye } from 'react-icons/fi';

export const DetailField = ({ label, children }) => (
  <div>
    <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">{label}</label>
    <div className="text-sm text-gray-900 break-words">{children ?? '—'}</div>
  </div>
);

export const Section = ({ title, children }) => (
  <div>
    <h4 className="text-xs font-black uppercase tracking-wider text-gray-500 border-b border-gray-100 pb-2 mb-3">{title}</h4>
    {children}
  </div>
);

export const FieldGrid = ({ children }) => <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">{children}</div>;

export const EmailValue = ({ person }) => (
  <span className="inline-flex items-center gap-1.5 flex-wrap">
    <span>{person.email || '—'}</span>
    {person.googleId && <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-blue-50 text-blue-700 border border-blue-200">Google</span>}
    {person.appleId && <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-gray-100 text-gray-800 border border-gray-300">Apple</span>}
  </span>
);

export const DocThumb = ({ label, url, status, onPreview, onApprove, approving }) => {
  if (!url) return null;
  const isPdf = String(url).toLowerCase().includes('.pdf');
  const isVideo = /\.(mp4|webm|mov)(\?|$)/i.test(String(url)) || String(url).includes('/video/');
  const openPreview = () => (isVideo ? window.open(url, '_blank', 'noopener,noreferrer') : onPreview({ url, title: label }));
  const value = String(status || 'pending').toLowerCase();
  const tone = value === 'verified' || value === 'approved'
    ? 'bg-green-50 text-green-700 border-green-100'
    : value === 'rejected' ? 'bg-red-50 text-red-700 border-red-100' : 'bg-amber-50 text-amber-700 border-amber-100';

  return (
    <div className="rounded-xl border border-gray-100 overflow-hidden bg-gray-50">
      <div className="px-3 py-2 flex items-center justify-between gap-2 border-b border-gray-100 bg-white">
        <div className="min-w-0">
          <p className="text-xs font-bold text-gray-800 capitalize truncate">{label}</p>
          <span className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border ${tone}`}>
            {value.replace(/_/g, ' ')}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button type="button" onClick={openPreview} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer" title="Preview">
            <FiEye className="w-3.5 h-3.5" />
          </button>
          <a href={url} target="_blank" rel="noopener noreferrer" className="p-1.5 text-gray-600 hover:bg-gray-100 rounded-lg" title="Open">
            <FiExternalLink className="w-3.5 h-3.5" />
          </a>
          <a href={url} download target="_blank" rel="noopener noreferrer" className="p-1.5 text-gray-600 hover:bg-gray-100 rounded-lg" title="Download">
            <FiDownload className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
      <button type="button" onClick={openPreview} className="block w-full text-left cursor-pointer">
        {isVideo ? (
          <video src={url} className="w-full h-40 object-cover bg-black" muted />
        ) : isPdf ? (
          <div className="h-40 flex items-center justify-center text-xs font-semibold text-gray-500">PDF document — click to preview</div>
        ) : (
          <img src={url} alt={label} className="w-full h-40 object-cover" loading="lazy" />
        )}
      </button>
      {onApprove ? (
        <div className="p-2 border-t border-gray-100 bg-white">
          <button
            type="button"
            disabled={approving || value === 'verified' || value === 'approved'}
            onClick={onApprove}
            className="w-full inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white border border-emerald-100 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <FiCheck className="w-3.5 h-3.5" />
            {approving ? 'Approving...' : 'Approve Document'}
          </button>
        </div>
      ) : null}
    </div>
  );
};
