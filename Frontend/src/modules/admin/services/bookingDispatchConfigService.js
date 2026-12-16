import api from '../../../services/api';

export const getBookingDispatchConfigs = async () => {
  const response = await api.get('/admin/booking-dispatch-config');
  return response.data;
};

export const updateGlobalDispatchConfig = async (payload) => {
  const response = await api.put('/admin/booking-dispatch-config/default', payload);
  return response.data;
};

export const updateServiceDispatchConfig = async (serviceId, payload) => {
  const response = await api.put(`/admin/booking-dispatch-config/service/${serviceId}`, payload);
  return response.data;
};

export const deleteServiceDispatchConfig = async (serviceId) => {
  const response = await api.delete(`/admin/booking-dispatch-config/service/${serviceId}`);
  return response.data;
};

export const getBookingDispatchCandidates = async (bookingId, params = {}) => {
  const response = await api.get(`/admin/booking-dispatch-config/bookings/${bookingId}/candidates`, { params });
  return response.data;
};

export const manualDispatchBooking = async (bookingId, payload) => {
  const response = await api.post(`/admin/booking-dispatch-config/bookings/${bookingId}/dispatch`, payload);
  return response.data;
};

export const updatePartnerRadius = async (roleType, id, payload) => {
  const response = await api.patch(`/admin/booking-dispatch-config/partner-radius/${roleType}/${id}`, payload);
  return response.data;
};
