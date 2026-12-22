import React, { useState, useEffect, useRef } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { FiChevronLeft, FiAlertTriangle, FiMinus, FiPlus } from 'react-icons/fi';
import BookingSteps, { CART_STEPS } from '../../components/common/BookingSteps';
import api from '../../../../services/api';
import toast from 'react-hot-toast';
import { createDraft, saveCart, useBookingCarts } from '../../services/bookingCart';

// Loading Shimmer Skeletons
const ShimmerRow = () => <div className="h-32 bg-white rounded-2xl border border-slate-100 animate-pulse" />;

const PackagesSkeleton = () => (
  <div className="bg-[#F8FCFC] min-h-screen pb-56 px-5 pt-4 space-y-6 animate-pulse">
    <div className="h-10 w-full flex items-center gap-3">
      <div className="h-9 w-9 bg-gray-50 rounded-full border border-gray-100"></div>
      <div className="h-8 w-1/3 bg-gray-50 rounded-lg"></div>
    </div>
    <div className="space-y-2">
      <div className="h-5 bg-gray-50 rounded-lg w-2/5"></div>
      <div className="h-4 bg-gray-50 rounded-lg w-3/5"></div>
    </div>
    <div className="space-y-3">
      <ShimmerRow />
      <ShimmerRow />
      <ShimmerRow />
      <ShimmerRow />
    </div>
  </div>
);

// Two lines of the description, with "View details" only when the text is really cut off
const ItemDescription = ({ text, duration, warranty, open, onToggle }) => {
  const hasMeta = Boolean(duration || warranty);
  const ref = useRef(null);
  const [cutOff, setCutOff] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => { if (!open) setCutOff(el.scrollHeight > el.clientHeight + 1); };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [text, open]);

  return (
    <>
      {text && (
        <p ref={ref} className={`mt-3 pt-3 border-t border-slate-100 text-body text-slate-500 ${open ? '' : 'line-clamp-2'}`}>
          {text}
        </p>
      )}
      {open && hasMeta && (
        <div className={`${text ? 'mt-2' : 'mt-3 pt-3 border-t border-slate-100'} space-y-1 text-body text-slate-500`}>
          {duration && <p>Duration: <span className="font-semibold text-slate-700">{duration}</span></p>}
          {warranty && <p>Warranty: <span className="font-semibold text-slate-700">{warranty}</span></p>}
        </div>
      )}
      {(cutOff || open || hasMeta) && (
        <button type="button" aria-expanded={open} onClick={onToggle} className="mt-1.5 text-body font-bold text-[#0A8D84]">
          {open ? 'Show less' : 'View details'}
        </button>
      )}
    </>
  );
};

const OneTimeServicePackages = () => {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  // Params from Step 1
  const brandId = searchParams.get('brandId');
  const issueIds = searchParams.get('issueIds');
  const customIssueText = searchParams.get('customIssueText') || '';
  const linkedItem = searchParams.get('item'); // set when a banner points at one item

  // API States
  const [loading, setLoading] = useState(true);
  const [service, setService] = useState(null);
  const [brand, setBrand] = useState(null);
  const [subServices, setSubServices] = useState([]);
  
  // Interaction States
  const [expanded, setExpanded] = useState([]); // items showing their full description
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiFailed, setApiFailed] = useState(false);
  const cart = useBookingCarts().find(c => c.slug === slug);

  useEffect(() => {
    fetchData();
  }, [slug, brandId, issueIds, linkedItem]);

  useEffect(() => {
    if (!loading && linkedItem) {
      document.getElementById(`item-${linkedItem}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [loading, linkedItem]);

  const fetchData = async () => {
    try {
      setLoading(true);
      setApiFailed(false);

      // 1. Fetch service details
      const svcRes = await api.get(`/users/one-time-services/${slug}`);
      if (!svcRes.data.success) throw new Error('Service details not found');
      
      const srv = svcRes.data.data;
      setService(srv);
      
      // 2. Fetch Brand Details if brandId is present
      if (brandId && brandId !== 'other') {
        const brandsRes = await api.get(`/users/one-time-services/${srv._id}/brands`);
        if (brandsRes.data.success) {
          const selectedBr = brandsRes.data.data.find(b => b._id === brandId);
          if (selectedBr) setBrand(selectedBr);
        }
      } else if (brandId === 'other') {
        setBrand({ _id: 'other', brandName: 'Others', logo: null });
      }

      // 3. Fetch sub-services for this service + brand
      const subRes = await api.get(`/services/${srv._id}/sub-services`, {
        params: { brandId: brandId || undefined, issueIds: issueIds || undefined }
      });
      if (subRes.data.success) {
        const fetchedSubServices = subRes.data.data;
        setSubServices(fetchedSubServices);

        if (linkedItem && !fetchedSubServices.some(sub => sub.subServiceId === linkedItem)) {
          toast('That item is no longer available. Here is the full list.');
        }
      } else {
        throw new Error('Failed to load sub-services');
      }

    } catch (error) {
      console.error('Error fetching dynamic Step 2 details:', error);
      setApiFailed(true);
    } finally {
      setLoading(false);
    }
  };

  // What is added here is the cart itself
  const qtyOf = (id) => cart?.items.find(i => i.id === id)?.qty || 0;
  const added = subServices.filter(sub => qtyOf(sub.subServiceId) > 0);
  const itemCount = added.reduce((sum, sub) => sum + qtyOf(sub.subServiceId), 0);
  const totalPrice = added.reduce((sum, sub) => sum + (sub.price || 0) * qtyOf(sub.subServiceId), 0);

  const cartWith = (quantityOf) => ({
    slug,
    serviceId: service._id,
    serviceName: service.name,
    brandId,
    brandName: brand?.brandName || null,
    issueIds,
    customIssueText,
    items: subServices
      .map(sub => ({ id: sub.subServiceId, name: sub.name, price: sub.price || 0, qty: quantityOf(sub.subServiceId) }))
      .filter(item => item.qty > 0)
  });

  const setQty = (id, qty) => saveCart(cartWith(other => (other === id ? qty : qtyOf(other))));

  const handleContinue = async () => {
    if (subServices.length > 0) {
      saveCart(cartWith(qtyOf)); // with the brand and issue chosen on the way here
      navigate('/user/cart', { state: { fromPackages: slug } });
      return;
    }
    // A service with no items cannot sit in the cart, so it goes step by step
    try {
      setIsSubmitting(true);
      const draftId = await createDraft(cartWith(qtyOf));
      navigate(`/user/one-time-checkout?draftId=${draftId}`);
    } catch (error) {
      console.error('Draft booking creation failure:', error);
      toast.error(error.response?.data?.message || 'Something went wrong. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) return <PackagesSkeleton />;

  if (apiFailed || !service) {
    return (
      <div className="min-h-screen bg-white p-6 flex flex-col items-center justify-center text-center space-y-6">
        <div className="h-16 w-16 bg-red-50 rounded-full flex items-center justify-center text-red-500">
          <FiAlertTriangle size={32} />
        </div>
        <div>
          <h3 className="text-title font-bold text-gray-800">Connection Failed</h3>
          <p className="text-body text-gray-400 font-bold mt-1">Couldn't load sub-services list. Tap below to retry.</p>
        </div>
        <button
          onClick={fetchData}
          className="px-6 py-3 bg-[#10AFA5] hover:bg-[#0E9D94] text-white font-bold text-body rounded-2xl transition-all"
        >
          Retry Load
        </button>
      </div>
    );
  }

  return (
    <div className="bg-[#F8FCFC] min-h-screen pb-28">
      <header className="h-14 px-4 flex items-center gap-2 sticky top-0 z-10 bg-white">
        <button type="button" onClick={() => navigate(-1)} aria-label="Back" className="p-2 -ml-2 text-[#0F172A]">
          <FiChevronLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h1 className="text-title leading-snug font-bold text-[#0F172A]">Choose services</h1>
          <p className="text-caption text-slate-500 truncate">{[service.name, brand?.brandName].filter(Boolean).join(' · ')}</p>
        </div>
      </header>
      <div className="bg-white border-b border-slate-100">
        <BookingSteps current={0} steps={subServices.length > 0 ? CART_STEPS : undefined} />
      </div>

      {/* Main Form Area */}
      <div className="px-4 pt-4">
        {/* Dynamic Sub-Services List */}
        <div className="flex flex-col gap-3">
          {subServices.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl text-center border border-gray-100 space-y-4">
              <p className="text-gray-400 text-body font-bold">No additional services available for this brand</p>
              <button
                onClick={handleContinue}
                disabled={isSubmitting}
                className="px-6 py-2.5 bg-[#10AFA5] text-white text-caption font-bold rounded-xl uppercase tracking-wider active:scale-95 transition-all"
              >
                Continue with Basic Service
              </button>
            </div>
          ) : (
            subServices.map(sub => {
              const id = sub.subServiceId;
              const qty = qtyOf(id);
              const open = expanded.includes(id);

              return (
                <div
                  key={id}
                  id={`item-${id}`}
                  className={`bg-white p-4 rounded-2xl border transition-colors ${
                    id === linkedItem ? 'ring-2 ring-[#10AFA5] ring-offset-2 ' : ''
                  }${qty > 0 ? 'border-[#10AFA5]' : 'border-slate-100'}`}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex-1 min-w-0">
                      {sub.isRecommended && (
                        <span className="inline-block mb-1 px-1.5 py-0.5 rounded-md bg-[#F0FDFA] text-[#0A8D84] text-caption font-bold">
                          Recommended
                        </span>
                      )}
                      <h3 className="text-card font-bold text-[#0F172A] leading-snug">{sub.name}</h3>
                      <p className="mt-1 text-card font-bold text-[#0F172A]">₹{(sub.price || 0).toLocaleString('en-IN')}</p>
                    </div>

                    {qty === 0 ? (
                      <button type="button" onClick={() => setQty(id, 1)} aria-label={`Add ${sub.name}`} className="w-24 h-10 shrink-0 rounded-xl border border-[#10AFA5] text-[#0A8D84] text-card font-bold active:scale-95">
                        Add
                      </button>
                    ) : (
                      <div className="w-24 h-10 shrink-0 rounded-xl bg-[#10AFA5] text-white flex items-center justify-between">
                        <button type="button" onClick={() => setQty(id, qty - 1)} aria-label={`One less ${sub.name}`} className="w-8 h-full flex items-center justify-center">
                          <FiMinus className="w-4 h-4" />
                        </button>
                        <span className="text-card font-bold">{qty}</span>
                        <button type="button" onClick={() => setQty(id, qty + 1)} aria-label={`One more ${sub.name}`} className="w-8 h-full flex items-center justify-center">
                          <FiPlus className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {(sub.description || sub.estimatedDuration || sub.warranty) && (
                    <ItemDescription
                      text={sub.description}
                      duration={sub.estimatedDuration}
                      warranty={sub.warranty}
                      open={open}
                      onToggle={() => setExpanded(list => (open ? list.filter(x => x !== id) : [...list, id]))}
                    />
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {subServices.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-100 z-20 max-w-[480px] mx-auto px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] flex items-center gap-4">
          <div className="flex-1 min-w-0">
            <p className="text-card font-bold text-[#0F172A]">
              {itemCount === 0
                ? 'Nothing added yet'
                : `${itemCount} ${itemCount === 1 ? 'item' : 'items'} added · ₹${totalPrice.toLocaleString('en-IN')}`}
            </p>
            <p className="text-caption text-slate-500 truncate">
              {itemCount === 0 ? 'Tap Add on a service' : added.map(sub => sub.name).join(', ')}
            </p>
          </div>
          <button
            type="button"
            onClick={handleContinue}
            disabled={itemCount === 0}
            className="h-12 px-6 shrink-0 rounded-2xl bg-[#10AFA5] text-white text-card font-bold disabled:bg-slate-200 disabled:text-slate-500"
          >
            View cart
          </button>
        </div>
      )}
    </div>
  );
};

export default OneTimeServicePackages;
