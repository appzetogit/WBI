/** Who is asking to be paid. Engineer and worker requests do not carry a vendor. */
export const requesterOf = (request) => {
  const fromSource = { engineer: 'Engineer', worker: 'Worker' }[request.source];
  const [type, person] = [['Engineer', request.engineerId], ['Worker', request.workerId], ['Vendor', request.vendorId]]
    .find(([, value]) => value && typeof value === 'object') || [fromSource || 'Vendor', null];
  const name = person?.businessName || person?.name || '';
  return { type, person, name, contact: [person?.businessName && person?.name, person?.phone].filter(Boolean).join(' • ') };
};

/**
 * Whether approving needs the bank's reference (UTR). Sending one tells the API
 * the money has already moved, so it must never be made up.
 */
export const needsReference = (request) =>
  request.status === 'awaiting_manual_transfer' || !request.source || request.source === 'legacy_earnings';
