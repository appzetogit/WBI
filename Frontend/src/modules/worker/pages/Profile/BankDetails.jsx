import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import PageHeader from '../../../engineer/components/common/PageHeader';
import workerService from '../../../../services/workerService';

const BankDetails = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    accountHolder: '',
    bankName: '',
    accountNumber: '',
    ifscCode: ''
  });

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await workerService.getProfile();
        if (res.success && res.worker) {
          const w = res.worker;
          setFormData({
            accountHolder: w.bankDetails?.accountHolder || w.name || '',
            bankName: w.bankDetails?.bankName || '',
            accountNumber: w.bankDetails?.accountNumber || '',
            ifscCode: w.bankDetails?.ifscCode || ''
          });
        }
      } catch (err) {
        toast.error('Failed to load bank details');
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, []);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSave = async () => {
    if (!formData.accountNumber || !formData.ifscCode) {
      toast.error('Account Number and IFSC Code are required');
      return;
    }
    
    setSaving(true);
    try {
      await workerService.updateProfile({
        bankDetails: formData
      });
      toast.success('Bank details updated successfully');
      navigate(-1);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update bank details');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FCFC] flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-teal-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  const fields = [
    { name: 'accountHolder', label: 'Account holder name', placeholder: 'Name as in your bank', extra: 'uppercase' },
    { name: 'bankName', label: 'Bank name', placeholder: 'e.g. State Bank of India' },
    { name: 'accountNumber', label: 'Account number', placeholder: 'Account number', inputMode: 'numeric' },
    { name: 'ifscCode', label: 'IFSC code', placeholder: 'e.g. SBIN0001234', extra: 'uppercase', maxLength: 11 }
  ];

  return (
    <div className="min-h-screen bg-[#F8FCFC]">
      <div className="sticky top-0 z-30">
        <PageHeader title="Bank Details" onBack={() => navigate(-1)} />
      </div>

      <main className="px-4 py-3 space-y-3 max-w-md mx-auto">
        <p className="text-caption text-gray-500 px-1">Earnings from your one-time jobs are sent to this account.</p>

        <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 space-y-3">
          {fields.map((field) => (
            <label key={field.name} className="block">
              <span className="block text-caption font-bold text-gray-500 mb-1">{field.label}</span>
              <input
                type="text"
                name={field.name}
                value={formData[field.name]}
                onChange={handleChange}
                inputMode={field.inputMode}
                maxLength={field.maxLength}
                placeholder={field.placeholder}
                className={`w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-card font-semibold text-gray-900 placeholder:normal-case placeholder:font-medium placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-teal-500/30 ${field.extra || ''}`}
              />
            </label>
          ))}
        </section>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="w-full bg-teal-600 text-white text-card font-bold py-3 rounded-xl disabled:opacity-70"
        >
          {saving ? 'Saving...' : 'Save details'}
        </button>
      </main>
    </div>
  );
};

export default BankDetails;
