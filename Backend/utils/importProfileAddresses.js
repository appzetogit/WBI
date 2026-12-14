const User = require('../models/User');
const Address = require('../models/Address');

const PLACEHOLDERS = ['City', 'State', '000000'];
const usable = (value) => !!value && !PLACEHOLDERS.includes(value);

/**
 * Copies the old single address on the user profile into the Address
 * collection, once per user. The profile copy is left as it was.
 */
const importProfileAddresses = async (userId) => {
  // Claim first, so two requests at the same time cannot both import
  const user = await User.findOneAndUpdate(
    { _id: userId, addressesImported: { $ne: true }, 'addresses.0': { $exists: true } },
    { $set: { addressesImported: true } }
  ).select('addresses').lean();
  if (!user) return;

  try {
    // Includes deleted ones, so a removed address does not come back
    const existing = await Address.find({ userId }).lean();
    let hasDefault = existing.some(a => a.isActive && a.isDefault);

    for (const old of user.addresses) {
      const complete = old.addressLine1 && [old.city, old.state, old.pincode].every(usable)
        && Number.isFinite(old.lat) && Number.isFinite(old.lng);
      if (!complete || existing.some(a => a.fullAddress.includes(old.addressLine1))) continue;

      const type = old.type || 'home';
      await Address.create({
        userId,
        label: type.charAt(0).toUpperCase() + type.slice(1),
        houseNumber: old.addressLine2 || '',
        fullAddress: [old.addressLine2, old.addressLine1].filter(Boolean).join(', '),
        city: old.city,
        state: old.state,
        pincode: old.pincode,
        latitude: old.lat,
        longitude: old.lng,
        isDefault: !hasDefault
      });
      hasDefault = true;
    }
  } catch (error) {
    await User.updateOne({ _id: userId }, { $set: { addressesImported: false } });
    throw error;
  }
};

module.exports = { importProfileAddresses };
