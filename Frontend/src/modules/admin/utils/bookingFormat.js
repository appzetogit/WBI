export const formatDate = (value) => (value ? new Date(value).toLocaleDateString('en-IN') : '—');

export const formatSlot = ({ timeSlot, scheduledTime }) =>
  timeSlot?.start && timeSlot.start !== timeSlot.end
    ? `${timeSlot.start} - ${timeSlot.end}`
    : scheduledTime || timeSlot?.start || '—';
