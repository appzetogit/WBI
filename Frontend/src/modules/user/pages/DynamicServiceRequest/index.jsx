import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FiChevronLeft } from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import api from '../../../../services/api';
import DynamicForm from '../../../../components/common/DynamicForm';

// Fill in what we already know, matched on the field's label
const knownValues = (fields = [], address) => {
  let user = {};
  try {
    user = JSON.parse(localStorage.getItem('userData')) || {};
  } catch { /* nothing to prefill */ }
  const sources = [
    [/^(full )?name$/i, user.name],
    [/^(phone|mobile)( number)?$/i, String(user.phone || '').replace(/^\+91/, '')],
    [/^e-?mail( address)?$/i, user.email],
    [/^city$/i, address?.city],
    [/^(site |service |full )?address$/i, address?.fullAddress]
  ];
  return fields.reduce((values, field) => {
    const key = field.key || field.fieldKey || field.fieldName || field.name;
    const match = sources.find(([label]) => label.test(String(field.label || '').trim()));
    if (match?.[1]) values[key] = match[1];
    return values;
  }, {});
};

const DynamicServiceRequest = () => {
  const { subCatCode } = useParams();
  const navigate = useNavigate();
  const [schema, setSchema] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [reviewData, setReviewData] = useState(null);
  const [prefill, setPrefill] = useState({});
  const [draft, setDraft] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        setLoading(true);
        setDraft(null);
        const [res, saved] = await Promise.all([
          api.get(`/public/form-schemas/${subCatCode}`),
          api.get('/users/addresses').catch(() => null)
        ]);
        if (!cancelled && res.data?.success) {
          const list = saved?.data?.data || [];
          setPrefill(knownValues(res.data.data.fields, list.find(a => a.isDefault) || list[0]));
          setSchema(res.data.data);
        }
      } catch (err) {
        toast.error(err.response?.data?.message || 'Form not available');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [subCatCode]);

  const handleFormSubmit = (formData) => {
    setDraft(formData);
    setReviewData(formData);
  };

  const handleConfirm = async () => {
    if (!reviewData || !schema) return;
    setSubmitting(true);
    try {
      const res = await api.post('/public/service-requests', {
        subCatCode: schema.subCatCode,
        formData: reviewData
      });
      if (res.data?.success) {
        toast.success('Request submitted successfully');
        // Payment, live timeline and milestone approvals live on the tracking page,
        // which also works after a refresh or from My Bookings.
        navigate(`/user/service-request/track/${res.data.data.requestCode}`, { replace: true });
      } else {
        toast.error(res.data?.message || 'Submit failed');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Submit failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FCFC] p-4">
        <div className="h-10 w-10 bg-gray-200 rounded-full animate-pulse mb-6" />
        <div className="h-8 w-48 bg-gray-200 rounded-md animate-pulse mb-4" />
        <div className="h-64 bg-gray-200 rounded-3xl animate-pulse" />
      </div>
    );
  }

  if (!schema) {
    return (
      <div className="min-h-screen bg-[#F8FCFC] flex flex-col items-center justify-center p-6 text-center">
        <p className="text-lg font-bold text-gray-800 mb-2">Form not found</p>
        <button onClick={() => navigate(-1)} className="text-[#00a6a6] font-semibold">Go back</button>
      </div>
    );
  }

  if (reviewData) {
    return (
      <div className="min-h-screen bg-[#F8FCFC] pb-24">
        <header className="px-4 py-4 flex items-center gap-3">
          <button onClick={() => setReviewData(null)} className="w-10 h-10 rounded-full bg-white shadow flex items-center justify-center">
            <FiChevronLeft className="text-xl" />
          </button>
          <h1 className="text-lg font-bold text-gray-900">Review & Confirm</h1>
        </header>
        <div className="px-4">
          <div className="bg-white rounded-3xl border border-gray-100 p-5 shadow-sm space-y-3">
            <p className="text-sm font-semibold text-[#00a6a6]">{schema.subCategoryName}</p>
            {schema.basePrice > 0 && (
              <p className="text-sm text-gray-700">
                Estimated fee: <span className="font-bold">₹{Number(schema.basePrice).toLocaleString('en-IN')}</span>
                <span className="text-xs text-gray-500 block">Pay online after submit (Razorpay)</span>
              </p>
            )}
            {schema.fields.map((f) => {
              const key = f.key || f.fieldName;
              const val = reviewData[key];
              if (val === undefined || val === null || val === '') return null;
              return (
                <div key={key} className="border-b border-gray-50 pb-2">
                  <p className="text-xs text-gray-500">{f.label}</p>
                  <p className="text-sm font-medium text-gray-800">
                    {Array.isArray(val) ? val.join(', ') : String(val).startsWith('data:') ? 'File attached' : String(val)}
                  </p>
                </div>
              );
            })}
          </div>
          <button
            disabled={submitting}
            onClick={handleConfirm}
            className="mt-6 w-full py-3.5 rounded-xl text-white font-bold disabled:opacity-60"
            style={{ backgroundColor: '#00a6a6' }}
          >
            {submitting ? 'Submitting…' : 'Confirm & Submit'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white pb-6">
      <header className="sticky top-0 z-20 bg-white px-4 py-2 flex items-center gap-2 border-b border-slate-100">
        <button type="button" onClick={() => navigate(-1)} aria-label="Back" className="p-2 -ml-2 text-[#0F172A]">
          <FiChevronLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h1 className="text-title leading-snug font-bold text-[#0F172A]">{schema.subCategoryName}</h1>
          <p className="text-caption text-slate-500">{schema.categoryName}</p>
        </div>
      </header>
      <div className="px-4 pt-4">
        <p className="text-body text-slate-500 mb-5">Tell us what you need and we will assign a professional.</p>
        <DynamicForm
          key={schema.subCatCode}
          config={schema}
          initialData={draft || prefill}
          onSubmit={handleFormSubmit}
          submitLabel="Review"
          pinnedSubmit
        />
      </div>
    </div>
  );
};

export default DynamicServiceRequest;
