import React, { useEffect, useState } from 'react';
import { FiBriefcase, FiCheck, FiCrosshair, FiHome, FiMapPin, FiPlus, FiX } from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import api from '../../../../../services/api';
import flutterBridge from '../../../../../utils/flutterBridge';

const ICONS = { home: FiHome, office: FiBriefcase, work: FiBriefcase };

const loadAddresses = async () => {
  const res = await api.get('/users/addresses');
  return (res.data?.data || []).map(a => ({
    id: a._id,
    label: a.label || 'Home',
    text: a.fullAddress,
    city: a.city
  }));
};

const LocationSheet = ({ isOpen, onClose, currentAddress, onSelect, onAddNew }) => {
  const [addresses, setAddresses] = useState([]);
  const [status, setStatus] = useState('loading');
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    let cancelled = false;
    setStatus('loading');
    loadAddresses()
      .then(list => {
        if (cancelled) return;
        setAddresses(list);
        setStatus('ready');
      })
      .catch(() => !cancelled && setStatus('error'));

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      cancelled = true;
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const useCurrentLocation = async () => {
    setLocating(true);
    try {
      const { latitude, longitude } = await flutterBridge.getCurrentLocation();
      const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
      const response = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${apiKey}`
      );
      const data = await response.json();
      const result = data.status === 'OK' && data.results[0];
      if (!result) throw new Error('geocode');
      onSelect({ address: result.formatted_address, components: result.address_components });
    } catch (error) {
      toast.error(error.message === 'geocode'
        ? 'Could not read your address. Pick a saved one.'
        : 'Could not get your location. Check that location is on.');
    } finally {
      setLocating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end" role="dialog" aria-modal="true" aria-label="Choose location">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full max-h-[75vh] flex flex-col bg-white rounded-t-3xl shadow-2xl animate-slide-up">
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <h2 className="text-title font-bold text-[#0F172A]">Choose location</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-2 -mr-2 text-slate-500">
            <FiX className="w-5 h-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={useCurrentLocation}
          disabled={locating}
          className="mx-5 flex items-center gap-3 py-3 border-b border-slate-100 text-card font-bold text-[#10AFA5] disabled:opacity-60"
        >
          <FiCrosshair className="w-5 h-5" />
          {locating ? 'Finding your location…' : 'Use my current location'}
        </button>

        <div className="overflow-y-auto overscroll-contain px-5">
          {status === 'loading' && [1, 2].map(i => (
            <div key={i} className="h-12 my-3 rounded-xl bg-slate-100 animate-pulse" />
          ))}
          {status === 'error' && (
            <p className="py-5 text-body text-slate-500">Couldn't load your saved addresses.</p>
          )}
          {status === 'ready' && addresses.length === 0 && (
            <p className="py-5 text-body text-slate-500">No saved addresses yet.</p>
          )}
          {status === 'ready' && addresses.map(item => {
            const Icon = ICONS[item.label.toLowerCase()] || FiMapPin;
            const selected = item.text === currentAddress;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onSelect({
                  address: item.text,
                  components: [{ types: ['locality'], long_name: item.city || '' }]
                })}
                className="w-full flex items-center gap-3 py-3 border-b border-slate-100 last:border-0 text-left"
              >
                <Icon className="w-5 h-5 shrink-0 text-slate-500" />
                <span className="flex-1 min-w-0">
                  <span className="block text-card font-bold text-[#0F172A]">{item.label}</span>
                  <span className="block text-body text-slate-500 line-clamp-2">{item.text}</span>
                </span>
                {selected && <FiCheck className="w-5 h-5 shrink-0 text-[#10AFA5]" />}
              </button>
            );
          })}
        </div>

        <div className="px-5 pt-3 pb-[calc(16px+env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onAddNew}
            className="w-full h-11 rounded-2xl border border-[#10AFA5] text-[#10AFA5] text-card font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
          >
            <FiPlus className="w-4 h-4" />
            Add new address
          </button>
        </div>
      </div>
    </div>
  );
};

export default LocationSheet;
