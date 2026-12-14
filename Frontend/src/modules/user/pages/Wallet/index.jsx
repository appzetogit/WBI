import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiArrowDownLeft, FiArrowLeft, FiArrowUpRight, FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import { walletService } from '../../../../services/walletService';
import SectionHeading from '../Home/components/SectionHeading';

const PAGE_SIZE = 10;
const GROUPS = [
  { value: '', label: 'All' },
  { value: 'payments', label: 'Payments' },
  { value: 'refunds', label: 'Refunds' },
  { value: 'added', label: 'Money added' }
];
const PERIODS = [
  { value: '', label: 'All time' },
  { value: '30', label: 'Last 30 days' },
  { value: '180', label: 'Last 6 months' },
  { value: '365', label: 'Last 1 year' }
];
const MONEY_IN = ['credit', 'refund'];
const rupees = (amount) => `₹${Number(amount || 0).toLocaleString('en-IN')}`;

const Wallet = () => {
  const navigate = useNavigate();
  const [wallet, setWallet] = useState(null);
  const [filters, setFilters] = useState({ group: '', days: '', page: 1 });
  const [history, setHistory] = useState({ items: [], pages: 0, totalSpent: 0 });
  const [status, setStatus] = useState('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    walletService.getBalance()
      .then((res) => res.success && setWallet(res.data))
      .catch(() => { /* card shows a dash */ });
  }, [attempt]);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    walletService.getTransactions({
      page: filters.page,
      limit: PAGE_SIZE,
      group: filters.group || undefined,
      days: filters.days || undefined
    })
      .then((res) => {
        if (cancelled) return;
        if (!res.success) throw new Error(res.message);
        setHistory({
          items: res.data || [],
          pages: res.pagination?.pages || 0,
          totalSpent: res.summary?.totalSpent || 0
        });
        setStatus('ready');
      })
      .catch(() => !cancelled && setStatus('error'));
    return () => { cancelled = true; };
  }, [filters, attempt]);

  // Changing a filter always starts again from the first page
  const setFilter = (change) => setFilters((current) => ({ ...current, page: 1, ...change }));
  const filtered = filters.group || filters.days;

  return (
    <div className="min-h-screen bg-[#FAFAFA] pb-20">
      <header className="h-14 px-4 flex items-center gap-2 sticky top-0 z-40 bg-[#FAFAFA]">
        <button type="button" onClick={() => navigate(-1)} aria-label="Back" className="p-2 -ml-2 text-[#0F172A]">
          <FiArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-title font-bold text-[#0F172A]">Wallet</h1>
      </header>

      <main className="px-4 pt-2">
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm">
          <div className="p-4">
            <p className="text-body text-slate-500">Wallet balance</p>
            <p className="text-title font-bold text-[#0F172A]">{wallet ? rupees(wallet.balance) : '—'}</p>
            {wallet?.penalty > 0 && (
              <p className="mt-2 text-body font-bold text-orange-600">
                {rupees(wallet.penalty)} due, added to your next booking
              </p>
            )}
          </div>
          <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between">
            <span className="text-body text-slate-500">Total spent</span>
            <span className="text-card font-bold text-[#0F172A]">{rupees(history.totalSpent)}</span>
          </div>
        </div>

        <div className="mt-6">
          <SectionHeading title="History" className="mb-3" />

          <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-1" role="group" aria-label="Filter by type">
            {GROUPS.map((option) => (
              <button
                key={option.label}
                type="button"
                aria-pressed={filters.group === option.value}
                onClick={() => setFilter({ group: option.value })}
                className={`shrink-0 h-9 px-4 rounded-full border text-body font-bold ${filters.group === option.value ? 'bg-[#10AFA5] border-[#10AFA5] text-white' : 'bg-white border-slate-200 text-slate-600'}`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by period"
            value={filters.days}
            onChange={(e) => setFilter({ days: e.target.value })}
            className="mt-2 h-9 px-3 rounded-xl border border-slate-200 bg-white text-body text-slate-600"
          >
            {PERIODS.map((option) => <option key={option.label} value={option.value}>{option.label}</option>)}
          </select>

          <div className="mt-3 space-y-2">
            {status === 'loading' && [1, 2, 3].map((i) => (
              <div key={i} className="h-16 rounded-2xl bg-slate-100 animate-pulse" />
            ))}

            {status === 'error' && (
              <div className="text-center py-8 bg-white rounded-2xl border border-slate-100">
                <p className="text-body text-slate-500">Couldn't load your history.</p>
                <button type="button" onClick={() => setAttempt((n) => n + 1)} className="mt-2 text-body font-bold text-[#10AFA5]">
                  Try again
                </button>
              </div>
            )}

            {status === 'ready' && history.items.length === 0 && (
              <div className="text-center py-8 bg-white rounded-2xl border border-slate-100">
                <p className="text-body text-slate-500">{filtered ? 'Nothing matches this filter' : 'No wallet activity yet'}</p>
              </div>
            )}

            {status === 'ready' && history.items.map((item) => {
              const moneyIn = MONEY_IN.includes(item.type);
              const Icon = moneyIn ? FiArrowDownLeft : FiArrowUpRight;
              return (
                <div key={item.id} className="flex items-center gap-3 p-3 bg-white rounded-2xl border border-slate-100">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${moneyIn ? 'bg-green-50 text-green-600' : 'bg-slate-100 text-slate-600'}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-card font-bold text-[#0F172A] line-clamp-2">{item.description || 'Transaction'}</p>
                    <p className="text-caption text-slate-500">
                      {new Date(item.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      {item.status && item.status !== 'completed' && (
                        <span className="ml-2 capitalize font-bold text-orange-600">{item.status}</span>
                      )}
                    </p>
                  </div>
                  <p className={`text-card font-bold shrink-0 ${moneyIn ? 'text-green-600' : 'text-[#0F172A]'}`}>
                    {moneyIn ? '+' : '-'}{rupees(item.amount)}
                  </p>
                </div>
              );
            })}
          </div>

          {history.pages > 1 && status !== 'error' && (
            <nav className="mt-4 flex items-center justify-between" aria-label="History pages">
              <button
                type="button"
                disabled={filters.page <= 1 || status === 'loading'}
                onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}
                className="h-10 px-4 rounded-xl border border-slate-200 bg-white text-body font-bold text-slate-700 flex items-center gap-1 disabled:opacity-40"
              >
                <FiChevronLeft className="w-4 h-4" /> Previous
              </button>
              <span className="text-body text-slate-500">Page {filters.page} of {history.pages}</span>
              <button
                type="button"
                disabled={filters.page >= history.pages || status === 'loading'}
                onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
                className="h-10 px-4 rounded-xl border border-slate-200 bg-white text-body font-bold text-slate-700 flex items-center gap-1 disabled:opacity-40"
              >
                Next <FiChevronRight className="w-4 h-4" />
              </button>
            </nav>
          )}
        </div>
      </main>
    </div>
  );
};

export default Wallet;
