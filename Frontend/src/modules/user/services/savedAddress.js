// Helpers for addresses saved at /users/addresses

/** Address text without the flat / office number in front */
export const withoutHouseNumber = (saved) => {
  const prefix = saved.houseNumber ? `${saved.houseNumber}, ` : '';
  return prefix && saved.fullAddress.startsWith(prefix)
    ? saved.fullAddress.slice(prefix.length)
    : saved.fullAddress;
};

/**
 * Request body from what the map picker returns. `existing` is the address
 * being edited: its details are kept when the pin was not moved.
 * Returns null when city, state or pincode cannot be worked out.
 */
export const toAddressPayload = (houseNumber, location, label, existing) => {
  const components = location.components || [];
  const get = (type) => components.find(c => c.types.includes(type))?.long_name || '';
  const moved = !existing || location.address !== withoutHouseNumber(existing);
  const kept = moved ? {} : existing;

  const city = get('locality') || get('administrative_area_level_2') || kept.city;
  const state = get('administrative_area_level_1') || kept.state;
  const pincode = get('postal_code') || location.address.match(/\b\d{6}\b/)?.[0] || kept.pincode;
  if (!city || !state || !pincode) return null;

  const flat = (houseNumber || '').trim();
  return {
    label,
    houseNumber: flat,
    fullAddress: flat && !location.address.startsWith(`${flat}, `) ? `${flat}, ${location.address}` : location.address,
    street: get('route') || kept.street || '',
    area: get('sublocality') || kept.area || '',
    city,
    state,
    pincode,
    latitude: location.lat,
    longitude: location.lng
  };
};
