import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  FiArrowLeft, FiCreditCard, FiChevronRight, FiSmartphone, FiBriefcase,
  FiGlobe, FiTrash2, FiRefreshCw, FiDownload, FiCheck, FiPlus
} from 'react-icons/fi';
import BottomNav from '../../components/layout/BottomNav';
import userPaymentMethodService from '../../../../services/userPaymentMethodService';
import { loadRazorpay } from '../../../../utils/loadRazorpay';

const METHOD_ICONS = { upi: FiSmartphone, card: FiCreditCard, netbanking: FiGlobe, wallet: FiBriefcase };

const ManagePaymentMethods = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [methods, setMethods] = useState([]);
  const [config, setConfig] = useState(null);
  const [busy, setBusy] = useState(false);
  const [otpModal, setOtpModal] = useState(null); // { action, id }
  const [otp, setOtp] = useState('');
  const [history, setHistory] = useState([]);
  const [showHistory, setShowHistory] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await userPaymentMethodService.list();
      if (res.success) {
        setMethods(res.data?.methods || []);
        setConfig(res.data?.config || null);
      }
    } catch {
      toast.error('Failed to load payment methods');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const addMethod = async (methodType) => {
    setBusy(true);
    try {
      await loadRazorpay();
      const start = await userPaymentMethodService.startInstrument(methodType);
      if (!start.success) throw new Error(start.message || 'Failed to start');
      const d = start.data;

      await new Promise((resolve, reject) => {
        const rzp = new window.Razorpay({
          key: d.keyId,
          amount: Math.round(d.amount * 100),
          currency: d.currency || 'INR',
          name: 'WBI',
          description: 'Verify payment method (refundable)',
          order_id: d.orderId,
          customer_id: d.customerId,
          prefill: d.prefill || {},
          notes: d.notes || {},
          theme: { color: '#0D9488' },
          method: { upi: true, card: true, netbanking: false, wallet: false },
          handler: async (response) => {
            try {
              const conf = await userPaymentMethodService.confirmInstrument({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature
              });
              if (conf.success) {
                toast.success('Payment method saved. Verification amount will be refunded.');
                await load();
                resolve();
              } else {
                toast.error(conf.message || 'Failed to save method');
                reject(new Error(conf.message));
              }
            } catch (e) {
              toast.error(e?.response?.data?.message || e.message || 'Confirm failed');
              reject(e);
            }
          },
          modal: {
            ondismiss: () => reject(new Error('cancelled'))
          }
        });
        rzp.on('payment.failed', (resp) => {
          toast.error(resp?.error?.description || 'Payment failed');
          reject(new Error('payment_failed'));
        });
        rzp.open();
      });
    } catch (e) {
      if (e?.message !== 'cancelled') {
        toast.error(e?.response?.data?.message || e.message || 'Unable to open checkout');
      }
    } finally {
      setBusy(false);
    }
  };

  const requestRemove = async (id) => {
    try {
      await userPaymentMethodService.sendSensitiveOtp();
      toast.success('OTP sent to your phone');
      setOtp('');
      setOtpModal({ id });
    } catch (e) {
      toast.error(e?.response?.data?.message || 'Failed to send OTP');
    }
  };

  const confirmOtpAction = async () => {
    if (!otpModal) return;
    setBusy(true);
    try {
      await userPaymentMethodService.deleteMethod(otpModal.id, otp);
      toast.success('Payment method removed');
      setOtpModal(null);
      setOtp('');
      await load();
    } catch (e) {
      toast.error(e?.response?.data?.message || 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const loadHistory = async () => {
    setShowHistory(true);
    try {
      const res = await userPaymentMethodService.getHistory({ limit: 30 });
      setHistory(res.data || []);
    } catch {
      toast.error('Failed to load history');
    }
  };

  const downloadReceipt = async (id) => {
    try {
      const html = await userPaymentMethodService.downloadReceiptHtml(id);
      const w = window.open('', '_blank');
      if (w) {
        w.document.write(html);
        w.document.close();
        w.focus();
        w.print();
      }
    } catch {
      toast.error('Receipt unavailable');
    }
  };

  const retryPay = async (id) => {
    try {
      await loadRazorpay();
      const res = await userPaymentMethodService.retryPayment(id);
      if (!res.success) throw new Error(res.message);
      const d = res.data;
      await new Promise((resolve, reject) => {
        const rzp = new window.Razorpay({
          key: d.keyId,
          amount: Math.round(d.amount * 100),
          currency: d.currency || 'INR',
          name: 'WBI',
          description: 'Retry payment',
          order_id: d.orderId,
          customer_id: d.customerId || undefined,
          handler: async (response) => {
            try {
              const { default: paymentService } = await import('../../../../services/paymentService');
              await paymentService.verifyPayment({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                bookingId: d.bookingId
              });
              toast.success('Payment successful');
              loadHistory();
              resolve();
            } catch (e) {
              toast.error('Verification failed');
              reject(e);
            }
          },
          modal: { ondismiss: () => reject(new Error('cancelled')) }
        });
        rzp.open();
      });
    } catch (e) {
      if (e?.message !== 'cancelled') toast.error(e?.response?.data?.message || e.message || 'Retry failed');
    }
  };

  const enabledKeys = (config?.methods || []).map((m) => m.key);
  const addType = ['upi', 'card'].find((key) => enabledKeys.includes(key));
  const savedInstruments = methods.filter((m) => ['upi', 'card'].includes(m.type));

  return (
    <div className="min-h-screen bg-[#FAFAFA] pb-24">
      <header className="h-14 px-4 flex items-center gap-2 sticky top-0 z-20 bg-[#FAFAFA]">
        <button type="button" onClick={() => navigate(-1)} aria-label="Back" className="p-2 -ml-2 text-[#0F172A]">
          <FiArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-title font-bold text-[#0F172A]">Payment methods</h1>
      </header>

      <main className="px-4 pt-2 space-y-3">
        <h2 className="text-card font-bold text-[#0F172A]">Saved UPI and cards</h2>

        {loading ? (
          <div className="h-16 rounded-2xl bg-slate-100 animate-pulse" />
        ) : savedInstruments.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-100 py-6 text-center text-body text-slate-500">
            Nothing saved yet
          </div>
        ) : (
          savedInstruments.map((m) => (
            <div key={m.id} className="rounded-2xl bg-white border border-slate-100 p-3 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#10AFA5]/10 text-[#10AFA5] flex items-center justify-center shrink-0">
                {React.createElement(METHOD_ICONS[m.type] || FiCreditCard, { className: 'w-5 h-5' })}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-card font-bold text-[#0F172A] truncate">{m.maskedDisplay}</p>
                <p className="text-caption text-slate-500">{m.type === 'upi' ? 'UPI' : 'Card'}</p>
              </div>
              <button type="button" aria-label="Remove" disabled={busy} onClick={() => requestRemove(m.id)} className="p-2 text-slate-400">
                <FiTrash2 className="w-4 h-4" />
              </button>
            </div>
          ))
        )}

        {addType && (
          <div>
            <button
              type="button"
              disabled={busy}
              onClick={() => addMethod(addType)}
              className="w-full h-11 rounded-2xl border border-[#10AFA5] text-[#10AFA5] text-card font-bold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <FiPlus className="w-4 h-4" /> Add UPI or card
            </button>
            <p className="mt-2 text-caption text-slate-500 text-center">
              {config?.gateway?.verificationNote ||
                'We will debit ₹1 to verify a new payment method. This will be refunded after verification.'}
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={loadHistory}
          className="w-full rounded-2xl bg-white border border-slate-100 p-4 flex items-center justify-between text-card font-bold text-[#0F172A]"
        >
          Payment history <FiChevronRight className="w-4 h-4 text-slate-400" />
        </button>
      </main>

      {otpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-5 space-y-3">
            <h3 className="font-bold text-gray-900">Confirm with OTP</h3>
            <p className="text-xs text-gray-500">Enter the OTP sent to your registered phone.</p>
            <input
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="6-digit OTP"
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm tracking-widest text-center"
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => setOtpModal(null)} className="flex-1 py-2.5 rounded-xl border text-sm font-semibold">
                Cancel
              </button>
              <button type="button" disabled={busy || otp.length < 4} onClick={confirmOtpAction} className="flex-1 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold flex items-center justify-center gap-1">
                <FiCheck /> Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {showHistory && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40">
          <div className="bg-white w-full max-w-[480px] rounded-t-2xl p-5 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-gray-900">Payment history</h3>
              <button type="button" onClick={() => setShowHistory(false)} className="text-sm text-gray-500">Close</button>
            </div>
            <div className="space-y-2">
              {history.length === 0 ? (
                <p className="text-sm text-gray-500 py-6 text-center">No transactions</p>
              ) : (
                history.map((h) => (
                  <div key={h.id} className="border border-gray-100 rounded-xl p-3">
                    <div className="flex justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-gray-900">{h.title}</p>
                        <p className="text-[11px] text-gray-500">
                          {h.paymentMethod || '—'} · {h.paymentStatus || '—'}
                        </p>
                      </div>
                      <p className="text-sm font-bold">₹{Number(h.amount || 0).toLocaleString('en-IN')}</p>
                    </div>
                    <div className="flex gap-2 mt-2">
                      {h.canReceipt && (
                        <button type="button" onClick={() => downloadReceipt(h.id)} className="text-[11px] font-semibold text-teal-700 flex items-center gap-1">
                          <FiDownload /> Receipt
                        </button>
                      )}
                      {h.canRetry && (
                        <button type="button" onClick={() => retryPay(h.id)} className="text-[11px] font-semibold text-amber-700 flex items-center gap-1">
                          <FiRefreshCw /> Retry
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
};

export default ManagePaymentMethods;
