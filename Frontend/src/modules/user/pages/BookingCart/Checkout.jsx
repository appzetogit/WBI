import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { FiCamera, FiChevronLeft, FiMinus, FiPlus, FiShoppingCart, FiTrash2, FiX } from 'react-icons/fi';
import toast from 'react-hot-toast';
import api from '../../../../services/api';
import BookingSteps, { CART_STEPS } from '../../components/common/BookingSteps';
import { calculateCharges } from '../OneTimeServicePackages/charges';
import BrandSheet from '../../components/common/BrandSheet';
import { forgetService, recall, remember } from '../../services/bookingMemory';
import { createDraft, getCart, itemsTotal, packagesPath, removeCart, saveCart, useBookingCarts } from '../../services/bookingCart';

const rupees = (n) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const MAX_PHOTOS = 5;

// Calendar day in local time; toISOString() would give the day before in India
const toDay = (date) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, '0'),
  String(date.getDate()).padStart(2, '0')
].join('-');

const Card = ({ title, aside, children }) => (
  <section className="bg-white rounded-2xl border border-slate-100 p-4">
    <div className="flex items-baseline justify-between gap-3 mb-3">
      <h2 className="text-card font-bold text-[#0F172A]">{title}</h2>
      {aside}
    </div>
    {children}
  </section>
);

const chip = (active) => `rounded-xl border text-body font-bold ${active ? 'border-[#10AFA5] bg-[#10AFA5]/10 text-[#0A8D84]' : 'border-slate-200 text-slate-600'}`;

const BookingCheckout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { slug } = useParams();
  const cart = useBookingCarts().find((c) => c.slug === slug);
  const [pricing, setPricing] = useState(null);
  const [brands, setBrands] = useState([]);
  const [changingBrand, setChangingBrand] = useState(false);
  const [pickingBrand, setPickingBrand] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // What was filled in earlier, so going back does not lose it
  const [saved] = useState(() => recall(slug, 'checkout'));
  const [when, setWhen] = useState(saved.when || 'now');
  const [day, setDay] = useState(saved.day || null);
  const [slot, setSlot] = useState(null);
  const [slotId, setSlotId] = useState(saved.slotId || null);
  const [dates, setDates] = useState([]);
  const [slots, setSlots] = useState(null);
  const [addresses, setAddresses] = useState(null);
  const [addressId, setAddressId] = useState(saved.addressId || null);
  const [choosing, setChoosing] = useState(false);
  const [note, setNote] = useState(saved.note || '');
  const [photos, setPhotos] = useState(saved.photos || []);
  const [uploading, setUploading] = useState(false);
  const serviceId = cart?.serviceId;
  const address = addresses?.find((a) => a._id === addressId);

  useEffect(() => {
    remember(slug, 'checkout', { when, day, slotId, addressId, note, photos });
  }, [when, day, slotId, addressId, note, photos]);

  useEffect(() => {
    api.get('/users/addresses').then((res) => {
      const list = res.data.data || [];
      setAddresses(list);
      setAddressId((id) => (list.find((a) => a._id === id) || list.find((a) => a.isDefault) || list[0])?._id || null);
    }).catch(() => {
      setAddresses([]);
      toast.error('Could not load your addresses');
    });
  }, []);

  useEffect(() => {
    if (when !== 'slot' || !serviceId) return;
    api.get(`/users/one-time-bookings/available-dates?serviceId=${serviceId}`).then((res) => {
      const open = (res.data.data || []).filter((d) => d.isAvailable).map((d) => toDay(new Date(d.date)));
      setDates(open);
      setDay((current) => (open.includes(current) ? current : open[0] || null));
    }).catch(() => toast.error('Could not load dates'));
  }, [when, serviceId]);

  useEffect(() => {
    if (when !== 'slot' || !serviceId || !day) return undefined;
    let current = true;
    setSlots(null);
    setSlot(null);
    api.get('/users/one-time-bookings/available-slots', {
      params: { date: day, serviceId, city: address?.city || '', pincode: address?.pincode || '' }
    }).then((res) => {
      if (!current) return;
      const list = res.data.data || [];
      setSlots(list);
      setSlot(list.find((s) => s.id === slotId && s.isAvailable) || null);
    }).catch(() => {
      if (current) setSlots([]);
    });
    return () => { current = false; };
  }, [when, serviceId, day, addressId, Boolean(address)]);

  const addPhotos = async (event) => {
    const files = [...event.target.files].slice(0, MAX_PHOTOS - photos.length);
    event.target.value = '';
    if (files.some((file) => file.size > 10 * 1024 * 1024)) {
      toast.error('Each photo must be under 10 MB');
      return;
    }
    setUploading(true);
    try {
      for (const file of files) {
        const body = new FormData();
        body.append('file', file);
        const res = await api.post('/upload-file', body, { headers: { 'Content-Type': 'multipart/form-data' } });
        setPhotos((list) => [...list, res.data.imageUrl]);
      }
    } catch {
      toast.error('Could not upload the photo. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  useEffect(() => {
    const saved = getCart(slug);
    if (!saved) return;
    api.get(`/one-time-services/${saved.slug}/detail`)
      .then((res) => {
        setPricing(res.data.pricing || null);
        setBrands(res.data.service?.requiresBrand ? res.data.brands || [] : []);
      })
      .catch(() => setPricing(null));

    // Prices may have changed, and items may have been withdrawn, since it was added
    api.get(`/services/${saved.serviceId}/sub-services`, {
      params: { brandId: saved.brandId || undefined, issueIds: saved.issueIds || undefined }
    }).then((res) => {
      const current = getCart(slug);
      if (!res.data.success || !current) return;
      const live = new Map(res.data.data.map((s) => [s.subServiceId, s]));
      const items = current.items
        .filter((i) => live.has(i.id))
        .map((i) => ({ ...i, name: live.get(i.id).name, price: live.get(i.id).price || 0 }));
      if (items.length < current.items.length) toast('Some items are no longer available and were removed.');
      saveCart({ ...current, items });
    }).catch(() => {});
  }, []);

  const changeQty = (id, step) => {
    saveCart({
      ...cart,
      items: cart.items
        .map((i) => (i.id === id ? { ...i, qty: i.qty + step } : i))
        .filter((i) => i.qty > 0)
    });
  };

  // Another brand can change the prices and which items apply
  const changeBrand = async (brandId) => {
    setPickingBrand(false);
    if (brandId === cart.brandId) return;
    const brandName = brands.find((b) => b._id === brandId)?.brandName || 'Others';
    setChangingBrand(true);
    try {
      const real = brandId === 'other' ? '' : brandId;
      const [itemsRes, problemsRes] = await Promise.all([
        api.get(`/services/${cart.serviceId}/sub-services`, { params: { brandId } }),
        api.get(`/one-time-services/${cart.serviceId}/problems?brandId=${real}`).catch(() => null)
      ]);
      const current = getCart(slug);
      const live = new Map(itemsRes.data.data.map((s) => [s.subServiceId, s]));
      const items = current.items
        .filter((i) => live.has(i.id))
        .map((i) => ({ ...i, name: live.get(i.id).name, price: live.get(i.id).price || 0 }));
      const problems = new Set((problemsRes?.data?.data || []).map((p) => p._id));
      const issueIds = (current.issueIds || '').split(',').filter((id) => id === 'other' || problems.has(id)).join(',') || null;
      const next = { ...current, brandId, brandName, issueIds, items };
      // The service screen should show the new brand too
      remember(current.slug, 'service', {
        ...recall(current.slug, 'service'),
        brand: { _id: brandId, brandName },
        issueIds: issueIds ? issueIds.split(',') : []
      });
      if (items.length === 0) {
        toast(`Choose the services for ${brandName}`);
        navigate(packagesPath(next));
        return;
      }
      if (items.length < current.items.length) toast(`Some items are not offered for ${brandName} and were removed.`);
      else if (itemsTotal(next) !== itemsTotal(current)) toast(`Prices updated for ${brandName}`);
      saveCart(next);
    } catch {
      toast.error('Could not change the brand. Please try again.');
    } finally {
      setChangingBrand(false);
    }
  };

  const handleBook = async () => {
    const scheduled = when === 'slot';
    try {
      setSubmitting(true);
      const draftId = await createDraft(cart);
      await api.put(`/users/one-time-bookings/draft/${draftId}`, {
        bookingType: scheduled ? 'scheduled' : 'instant',
        address: {
          type: address.label.toLowerCase(),
          addressLine1: address.fullAddress,
          addressLine2: address.street || '',
          city: address.city,
          state: address.state,
          pincode: address.pincode,
          lat: address.latitude,
          lng: address.longitude
        },
        scheduledDate: scheduled ? day : new Date(),
        scheduledTime: scheduled ? slot.time : 'ASAP'
      });
      await api.patch(`/booking-draft/${draftId}`, {
        specialInstructions: [cart.customIssueText, note.trim()].filter(Boolean).join('. '),
        customerPhotos: photos
      });
      const res = await api.post('/booking-draft/confirm', { draftId });
      // Booked, so nothing is left waiting in the cart
      forgetService(slug);
      navigate(scheduled ? `/user/booking/${res.data.bookingId}` : `/user/booking/searching/${res.data.bookingId}`, { replace: true });
      removeCart(slug);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Could not complete the booking. Please try again.');
      setSubmitting(false);
    }
  };

  const header = (
    <header className="h-14 px-4 flex items-center gap-2 sticky top-0 z-10 bg-white border-b border-slate-100">
      <button type="button" onClick={() => navigate(-1)} aria-label="Back" className="p-2 -ml-2 text-[#0F172A]">
        <FiChevronLeft className="w-5 h-5" />
      </button>
      <h1 className="text-title font-bold text-[#0F172A]">Checkout</h1>
    </header>
  );

  if (!cart) {
    return (
      <div className="min-h-screen bg-[#F8FCFC]">
        {header}
        <div className="px-6 pt-24 text-center">
          <FiShoppingCart className="w-10 h-10 mx-auto text-slate-300" />
          <p className="mt-4 text-title font-bold text-[#0F172A]">Nothing to check out</p>
          <p className="mt-1 text-body text-slate-500">This service is no longer in your cart.</p>
          <button type="button" onClick={() => navigate('/user/cart')} className="mt-6 h-12 px-8 rounded-2xl bg-[#10AFA5] text-white text-card font-bold">
            Go to cart
          </button>
        </div>
      </div>
    );
  }

  const missing = !address ? (addresses ? 'Add an address to continue' : '') : (when === 'slot' && !slot ? 'Pick a time to continue' : '');
  const total = itemsTotal(cart);
  const charges = pricing ? calculateCharges(total, pricing) : null;
  const rows = charges
    ? [
        ['Services total', rupees(total)],
        charges.visitCharge > 0 && ['Visit charge', rupees(charges.visitCharge)],
        charges.platformFee > 0 && ['Platform fee', rupees(charges.platformFee)],
        [`GST (${charges.gstPercent}%)`, rupees(charges.gst)],
        charges.discount > 0 && ['Discount', `- ${rupees(charges.discount)}`]
      ].filter(Boolean)
    : [['Services total', rupees(total)]];

  return (
    <div className="min-h-screen bg-[#F8FCFC] pb-32">
      {header}
      <div className="bg-white border-b border-slate-100">
        <BookingSteps current={1} steps={CART_STEPS} />
      </div>
      <div className="p-4 space-y-4">
        <section className="bg-white rounded-2xl border border-slate-100">
          <div className="px-4 py-3 border-b border-slate-100">
            <h2 className="text-card font-bold text-[#0F172A]">{cart.serviceName}</h2>
            {cart.brandName && (
              <p className="mt-0.5 text-body text-slate-500">
                {cart.brandName}
                {brands.length > 0 && (
                  <>
                    {' · '}
                    <button type="button" onClick={() => setPickingBrand(true)} disabled={changingBrand} className="font-bold text-[#0A8D84] disabled:opacity-50">
                      {changingBrand ? 'Changing…' : 'Change'}
                    </button>
                  </>
                )}
              </p>
            )}
          </div>
          <ul className="divide-y divide-slate-100">
            {cart.items.map((item) => (
              <li key={item.id} className="px-4 py-3 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-body font-bold text-[#0F172A]">{item.name}</p>
                  <p className="text-caption text-slate-500">{rupees(item.price)}</p>
                </div>
                <div className="flex items-center h-9 rounded-xl border border-slate-200 text-[#10AFA5]">
                  <button type="button" aria-label={item.qty === 1 ? `Remove ${item.name}` : `One less ${item.name}`} onClick={() => changeQty(item.id, -1)} className="w-9 h-full flex items-center justify-center">
                    {item.qty === 1 ? <FiTrash2 className="w-4 h-4" /> : <FiMinus className="w-4 h-4" />}
                  </button>
                  <span className="w-6 text-center text-body font-bold text-[#0F172A]">{item.qty}</span>
                  <button type="button" aria-label={`One more ${item.name}`} onClick={() => changeQty(item.id, 1)} className="w-9 h-full flex items-center justify-center">
                    <FiPlus className="w-4 h-4" />
                  </button>
                </div>
                <p className="w-16 text-right text-body font-bold text-[#0F172A]">{rupees(item.price * item.qty)}</p>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => (location.state?.fromPackages ? navigate(-2) : navigate(packagesPath(cart)))} className="w-full px-4 py-3 border-t border-slate-100 flex items-center justify-center gap-1.5 text-body font-bold text-[#10AFA5]">
            <FiPlus className="w-4 h-4" /> Add more
          </button>
        </section>

        <Card title="Photos of the problem" aside={<span className="text-caption text-slate-500">Optional</span>}>
          <div className="flex flex-wrap gap-2">
            {photos.map((url) => (
              <div key={url} className="relative w-16 h-16">
                <img src={url} alt="Problem" className="w-full h-full rounded-xl object-cover" />
                <button type="button" aria-label="Remove photo" onClick={() => setPhotos((list) => list.filter((p) => p !== url))} className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#0F172A] text-white flex items-center justify-center">
                  <FiX className="w-3 h-3" />
                </button>
              </div>
            ))}
            {photos.length < MAX_PHOTOS && (
              <label className="w-16 h-16 rounded-xl border-2 border-dashed border-slate-200 flex flex-col items-center justify-center text-slate-500 cursor-pointer">
                {uploading
                  ? <span className="w-4 h-4 border-2 border-slate-400 border-t-transparent rounded-full animate-spin" />
                  : <><FiCamera className="w-5 h-5" /><span className="text-caption">Add</span></>}
                <input type="file" accept="image/*" multiple disabled={uploading} onChange={addPhotos} className="hidden" />
              </label>
            )}
          </div>
        </Card>

        <Card title="Note for the technician" aside={<span className="text-caption text-slate-500">Optional</span>}>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            maxLength={300}
            placeholder="Gate code, parking, which room…"
            className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-body outline-none focus:border-[#10AFA5] resize-none"
          />
        </Card>

        <Card title="When do you need it?">
          <div className="grid grid-cols-2 gap-2">
            {[['now', 'Book now'], ['slot', 'Pick a slot']].map(([value, label]) => (
              <button key={value} type="button" aria-pressed={when === value} onClick={() => setWhen(value)} className={`h-11 ${chip(when === value)}`}>
                {label}
              </button>
            ))}
          </div>
          {when === 'slot' && (
            <>
              <div className="flex gap-2 overflow-x-auto scrollbar-hide mt-3">
                {dates.map((value) => (
                  <button key={value} type="button" data-day={value} aria-pressed={day === value} onClick={() => { setDay(value); setSlotId(null); }} className={`shrink-0 px-3 py-2 ${chip(day === value)}`}>
                    {new Date(`${value}T00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2 mt-3">
                {slots?.map((s) => (
                  <button key={s.id} type="button" disabled={!s.isAvailable} aria-pressed={slot?.id === s.id} onClick={() => { setSlot(s); setSlotId(s.id); }} className={`h-10 disabled:opacity-40 disabled:line-through ${chip(slot?.id === s.id)}`}>
                    {s.time}
                  </button>
                ))}
              </div>
              {!slots && <p className="text-caption text-slate-500 mt-3">Loading times…</p>}
              {slots?.length === 0 && <p className="text-caption text-slate-500 mt-3">No times open on this day.</p>}
            </>
          )}
        </Card>

        <Card
          title="Address"
          aside={address && addresses.length > 1 && (
            <button type="button" onClick={() => setChoosing((open) => !open)} className="text-body font-bold text-[#10AFA5]">
              {choosing ? 'Done' : 'Change'}
            </button>
          )}
        >
          {!addresses && <p className="text-body text-slate-500">Loading…</p>}
          {address && !choosing && (
            <p className="text-body text-slate-600"><span className="font-bold text-[#0F172A]">{address.label}</span> · {address.fullAddress}</p>
          )}
          {choosing && (
            <div className="space-y-2">
              {addresses.map((a) => (
                <button key={a._id} type="button" onClick={() => { setAddressId(a._id); setChoosing(false); }} className={`w-full p-3 text-left ${chip(a._id === addressId)}`}>
                  <span className="block">{a.label}</span>
                  <span className="block text-caption font-medium text-slate-500">{a.fullAddress}</span>
                </button>
              ))}
            </div>
          )}
          {addresses && (!address || choosing) && (
            <button type="button" onClick={() => navigate('/user/manage-addresses')} className="mt-2 w-full h-11 rounded-xl border border-dashed border-slate-300 flex items-center justify-center gap-1.5 text-body font-bold text-[#10AFA5]">
              <FiPlus className="w-4 h-4" /> Add address
            </button>
          )}
        </Card>

        <section className="bg-white rounded-2xl border border-slate-100 p-4 space-y-2">
          <h2 className="text-card font-bold text-[#0F172A] mb-3">Payment summary</h2>
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between text-body text-slate-500">
              <span>{label}</span>
              <span>{value}</span>
            </div>
          ))}
          {charges ? (
            <div className="flex justify-between text-card font-bold text-[#0F172A] border-t border-slate-100 pt-3">
              <span>Total payable</span>
              <span>{rupees(charges.total)}</span>
            </div>
          ) : (
            <p className="text-caption text-slate-500">GST and fees are added when you book.</p>
          )}
        </section>
      </div>

      <div className="fixed bottom-0 left-0 right-0 max-w-[480px] mx-auto z-20 bg-white border-t border-slate-100 px-4 pt-2 pb-[calc(12px+env(safe-area-inset-bottom))]">
        {missing && <p className="text-caption text-slate-500 text-center mb-1.5">{missing}</p>}
        <button type="button" onClick={handleBook} disabled={!address || Boolean(missing) || submitting || uploading || changingBrand} className="w-full h-12 rounded-2xl bg-[#10AFA5] text-white text-card font-bold disabled:bg-slate-200 disabled:text-slate-500">
          {submitting ? 'Booking…' : `${when === 'slot' ? 'Book slot' : 'Book now'} · ${rupees(charges ? charges.total : total)}`}
        </button>
      </div>

      <BrandSheet
        open={pickingBrand}
        brands={brands}
        selectedId={cart.brandId}
        onSelect={(brand) => changeBrand(brand._id)}
        onClose={() => setPickingBrand(false)}
      />
    </div>
  );
};

export default BookingCheckout;
