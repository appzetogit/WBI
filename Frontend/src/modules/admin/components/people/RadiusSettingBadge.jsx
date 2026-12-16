import React, { useState } from 'react';
import { toast } from 'react-hot-toast';
import { updatePartnerRadius } from '../../services/bookingDispatchConfigService';

/**
 * Displays a partner's active radius mode (Platform Default vs Custom) and lets Admin
 * reset to Platform Default or set a custom radius override.
 */
const RadiusSettingBadge = ({ roleType, partnerId, useDefaultRadius = true, radiusKm = 10, onUpdated }) => {
  const [editing, setEditing] = useState(false);
  const [customKm, setCustomKm] = useState(radiusKm || 10);
  const [busy, setBusy] = useState(false);

  const handleSave = async (nextUseDefault, nextKm) => {
    setBusy(true);
    try {
      const res = await updatePartnerRadius(roleType, partnerId, {
        useDefaultRadius: nextUseDefault,
        serviceRadiusKm: Number(nextKm) || 10
      });
      toast.success(res?.message || 'Radius setting updated');
      setEditing(false);
      onUpdated?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update radius');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-gray-900">{radiusKm != null ? `${radiusKm} km` : '—'}</span>
        <span
          className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
            useDefaultRadius
              ? 'bg-gray-100 text-gray-700 border-gray-200'
              : 'bg-blue-50 text-blue-700 border-blue-200'
          }`}
        >
          {useDefaultRadius ? 'Platform Default' : 'Custom Override'}
        </span>
        {!editing && (
          <button
            type="button"
            onClick={() => {
              setCustomKm(radiusKm || 10);
              setEditing(true);
            }}
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            Edit
          </button>
        )}
        {!useDefaultRadius && !editing && (
          <button
            type="button"
            disabled={busy}
            onClick={() => handleSave(true, radiusKm)}
            className="text-xs font-semibold text-gray-600 hover:underline disabled:opacity-50"
          >
            Reset to Default
          </button>
        )}
      </div>

      {editing && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <input
            type="number"
            min="1"
            max="200"
            value={customKm}
            onChange={(e) => setCustomKm(e.target.value)}
            className="w-20 px-2.5 py-1 border border-gray-300 rounded-lg text-xs"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => handleSave(false, customKm)}
            className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-xs font-semibold disabled:opacity-50"
          >
            Save Custom
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleSave(true, customKm)}
            className="px-2.5 py-1 rounded-lg bg-gray-100 text-gray-700 text-xs font-semibold disabled:opacity-50"
          >
            Use Default
          </button>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="px-2 py-1 text-xs text-gray-500"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
};

export default RadiusSettingBadge;
