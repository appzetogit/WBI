import React, { useState, useEffect, useRef } from 'react';
import { FiDollarSign, FiArrowUp, FiArrowDown, FiRefreshCw, FiX, FiFileText, FiClock, FiCheck, FiAlertCircle } from 'react-icons/fi';
import { motion, AnimatePresence } from 'framer-motion';
import PageHeader from '../../../engineer/components/common/PageHeader';
import workerWalletService from '../../../../services/workerWalletService';
import { useAppNotifications } from '../../../../hooks/useAppNotifications';
import { toast } from 'react-hot-toast';
import { useQuery, useQueryClient } from '@tanstack/react-query';

const Wallet = () => {
  const queryClient = useQueryClient();
  const socket = useAppNotifications('worker');

  const { data: walletData, isLoading, isFetching } = useQuery({
    queryKey: ['workerWalletData'],
    queryFn: async () => {
      const [walletRes, txnRes] = await Promise.all([
        workerWalletService.getWallet(),
        workerWalletService.getTransactions({ limit: 50 })
      ]);
      return {
        wallet: walletRes.success ? walletRes.data : {
          totalBalance: 0,
          availableBalance: 0,
          pendingBalance: 0,
          withdrawnAmount: 0
        },
        transactions: (txnRes.success ? txnRes.data : []) || []
      };
    }
  });

  const wallet = walletData?.wallet || {
    totalBalance: 0,
    availableBalance: 0,
    pendingBalance: 0,
    withdrawnAmount: 0
  };
  const transactions = walletData?.transactions || [];
  
  // Withdraw Modal State
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [upiId, setUpiId] = useState('');
  const [submittingWithdrawal, setSubmittingWithdrawal] = useState(false);

  useEffect(() => {
    if (socket) {
      socket.on('wallet_update', handleSocketUpdate);
      socket.on('transaction_updated', handleSocketUpdate);
      return () => {
        socket.off('wallet_update', handleSocketUpdate);
        socket.off('transaction_updated', handleSocketUpdate);
      };
    }
  }, [socket]);

  const handleSocketUpdate = () => {
    queryClient.invalidateQueries(['workerWalletData']);
  };

  const handleRefresh = () => {
    queryClient.invalidateQueries(['workerWalletData']);
  };

  const handleWithdrawSubmit = async () => {
    const amt = parseFloat(withdrawAmount);
    if (!amt || amt <= 0) return toast.error('Enter a valid amount');
    if (amt > wallet.availableBalance) return toast.error('Insufficient available balance');
    if (!upiId.trim()) return toast.error('UPI ID is required');

    setSubmittingWithdrawal(true);
    try {
      const res = await workerWalletService.requestWithdraw({
        amount: amt,
        bankDetails: { upiId }
      });
      if (res.success) {
        toast.success('Withdrawal requested successfully');
        setWithdrawOpen(false);
        setWithdrawAmount('');
        setUpiId('');
        queryClient.invalidateQueries(['workerWalletData']);
      }
    } catch (error) {
      toast.error(error.message || 'Failed to request withdrawal');
    } finally {
      setSubmittingWithdrawal(false);
    }
  };

  const formatDate = (dateStr) => {
    const d = new Date(dateStr);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (d.toDateString() === today.toDateString()) {
      return `Today, ${d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
    } else if (d.toDateString() === yesterday.toDateString()) {
      return `Yesterday, ${d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
    }
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'completed':
      case 'approved': return 'text-green-600 bg-green-50 border-green-200';
      case 'pending':
      case 'processing': return 'text-orange-600 bg-orange-50 border-orange-200';
      case 'failed':
      case 'cancelled':
      case 'rejected': return 'text-red-600 bg-red-50 border-red-200';
      default: return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const getTransactionIcon = (type) => {
    switch (type) {
      case 'worker_payment':
      case 'earnings_credit':
      case 'commission': return <FiArrowDown className="text-green-500 w-5 h-5" />;
      case 'penalty':
      case 'withdrawal': return <FiArrowUp className="text-red-500 w-5 h-5" />;
      default: return <FiDollarSign className="text-gray-500 w-5 h-5" />;
    }
  };

  if (isLoading && !walletData) {
    return (
      <div className="min-h-screen bg-[#F8FCFC] p-4 space-y-4">
        <div className="h-14 bg-white rounded animate-pulse w-full"></div>
        <div className="h-48 bg-white rounded-2xl animate-pulse w-full"></div>
        <div className="h-32 bg-white rounded-2xl animate-pulse w-full"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FCFC]  font-sans text-[#0F172A]">
      <div className="sticky top-0 z-40">
        <PageHeader
          title="Wallet"
          action={
            <button
              aria-label="Refresh"
              onClick={handleRefresh}
              className={`p-2 -mr-2 text-gray-600 shrink-0 ${isFetching ? 'animate-spin' : ''}`}
            >
              <FiRefreshCw className="w-5 h-5" />
            </button>
          }
        />
      </div>

      <div className="px-4 py-3 space-y-3">
        <div className="bg-gradient-to-br from-[#10AFA5] to-[#0A8F86] rounded-2xl p-4 text-white shadow-sm">
          <p className="text-body font-medium text-white/80">Available balance</p>
          <h2 className="text-2xl font-black tracking-tight">₹{wallet.availableBalance?.toLocaleString() || 0}</h2>

          <div className="grid grid-cols-2 gap-2 mt-3">
            <button
              onClick={() => setWithdrawOpen(true)}
              className="h-10 bg-white text-[#10AFA5] text-card font-bold rounded-xl active:scale-95 transition-transform"
            >
              Withdraw
            </button>
            <button
              onClick={() => {
                document.getElementById('transactions_section').scrollIntoView({ behavior: 'smooth' });
              }}
              className="h-10 bg-white/20 border border-white/30 text-white text-card font-bold rounded-xl active:scale-95 transition-transform"
            >
              History
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm grid grid-cols-3 divide-x divide-gray-100 py-2.5 text-center">
          {[
            ['Total earned', wallet.totalBalance, 'text-gray-900'],
            ['Pending', wallet.pendingBalance, 'text-orange-500'],
            ['Withdrawn', wallet.withdrawnAmount, 'text-teal-600']
          ].map(([label, value, color]) => (
            <div key={label} className="px-1">
              <p className="text-caption text-gray-500 font-medium">{label}</p>
              <p className={`text-card font-bold ${color}`}>₹{value?.toLocaleString() || 0}</p>
            </div>
          ))}
        </div>

        <div id="transactions_section">
          <h3 className="text-card font-bold text-gray-900 mb-2">Recent transactions</h3>

          {transactions.length === 0 ? (
            <div className="bg-white rounded-2xl p-5 flex flex-col items-center justify-center text-center shadow-sm border border-gray-100">
              <FiFileText className="w-8 h-8 text-gray-300 mb-2" />
              <h4 className="text-card font-bold text-gray-800 mb-1">No transactions yet</h4>
              <p className="text-body text-gray-500">Your completed jobs earnings will appear here.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {transactions.map(txn => (
                <div key={txn._id} className="bg-white rounded-2xl p-3 shadow-[0_2px_10px_rgba(0,0,0,0.02)] border border-gray-50 flex items-center gap-3 transition-all hover:shadow-md">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${['withdrawal', 'penalty'].includes(txn.type) ? 'bg-red-50' : 'bg-green-50'}`}>
                    {getTransactionIcon(txn.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-start mb-0.5">
                      <p className="font-bold text-[#0F172A] text-sm truncate pr-2">
                        {txn.description || txn.type.replace('_', ' ')}
                      </p>
                      <p className={`font-bold text-[15px] whitespace-nowrap ${['withdrawal', 'penalty'].includes(txn.type) ? 'text-[#0F172A]' : 'text-[#10AFA5]'}`}>
                        {['withdrawal', 'penalty'].includes(txn.type) ? '-' : '+'}₹{Math.abs(txn.amount).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex justify-between items-center mt-1">
                      <div className="flex flex-col">
                        {txn.bookingId && <p className="text-[11px] text-gray-400 font-medium mb-0.5">#WB{txn.bookingId.toString().substring(0,6).toUpperCase()}</p>}
                        <p className="text-xs text-gray-500">{formatDate(txn.createdAt)}</p>
                      </div>
                      <span className={`text-[10px] px-2 py-0.5 rounded uppercase tracking-wider font-bold border ${getStatusColor(txn.status)}`}>
                        {txn.status}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Withdraw Modal */}
      <AnimatePresence>
        {withdrawOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
            onClick={() => setWithdrawOpen(false)}
          >
            <motion.div 
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", bounce: 0, duration: 0.4 }}
              onClick={e => e.stopPropagation()}
              className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl relative"
            >
              <button onClick={() => setWithdrawOpen(false)} className="absolute top-5 right-5 p-2 bg-gray-100 rounded-full text-gray-600 hover:bg-gray-200">
                <FiX className="w-5 h-5" />
              </button>
              
              <h2 className="text-xl font-bold text-[#0F172A] mb-1">Withdraw Funds</h2>
              <p className="text-sm text-gray-500 mb-6">Transfer earnings to your bank account.</p>

              <div className="bg-teal-50 rounded-xl p-4 mb-6 flex justify-between items-center border border-teal-100">
                <span className="text-teal-800 text-sm font-bold">Available Balance</span>
                <span className="text-teal-600 text-lg font-black">₹{wallet.availableBalance.toLocaleString()}</span>
              </div>

              <div className="space-y-4 mb-8">
                <div>
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2 block">Withdrawal Amount (₹)</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <span className="text-gray-500 font-bold">₹</span>
                    </div>
                    <input 
                      type="number"
                      value={withdrawAmount}
                      onChange={(e) => setWithdrawAmount(e.target.value)}
                      placeholder="0.00"
                      max={wallet.availableBalance}
                      className="w-full pl-8 pr-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl font-bold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#10AFA5]/20 focus:border-[#10AFA5] transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2 block">UPI ID</label>
                  <input 
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="example@upi"
                    className="w-full px-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl font-medium text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#10AFA5]/20 focus:border-[#10AFA5] transition-all"
                  />
                </div>
              </div>

              <button 
                onClick={handleWithdrawSubmit}
                disabled={submittingWithdrawal}
                className={`w-full py-4 rounded-xl font-bold text-white shadow-[0_4px_15px_rgba(16,175,165,0.3)] transition-all active:scale-[0.98] ${submittingWithdrawal ? 'bg-gray-400 shadow-none' : 'bg-[#10AFA5] hover:bg-teal-600'}`}
              >
                {submittingWithdrawal ? 'Processing...' : 'Confirm Withdrawal'}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      
    </div>
  );
};

export default Wallet;
