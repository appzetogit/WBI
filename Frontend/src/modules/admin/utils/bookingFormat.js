export const formatDate = (value) => (value ? new Date(value).toLocaleDateString('en-IN') : '—');

/** "10:00 AM - 11:00 AM", or just the start when no end time is set (stored as "TBD") */
export const formatSlot = ({ timeSlot, scheduledTime }) => {
  const known = (value) => (value && value !== 'TBD' ? value : null);
  const start = known(timeSlot?.start);
  const end = known(timeSlot?.end);
  if (start && end && start !== end) return `${start} - ${end}`;
  return known(scheduledTime) || start || '—';
};
