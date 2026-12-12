const ACRONYMS = /\b(gst|cin|mca|upi|pan|roc)\b/gi;
export const words = (s) => String(s || '—')
  .replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase()
  .replace(/^./, (c) => c.toUpperCase()).replace(ACRONYMS, (a) => a.toUpperCase());
