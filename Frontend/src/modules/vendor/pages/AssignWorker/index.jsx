import React, { useState, useEffect, useLayoutEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FiUser, FiCheck, FiArrowRight, FiUserCheck, FiUsers } from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import { vendorTheme as themeColors } from '../../../../theme';
import Header from '../../components/layout/Header';
import BottomNav from '../../components/layout/BottomNav';
import { getBookingById, assignWorker as assignWorkerApi } from '../../services/bookingService';
import { getWorkers } from '../../services/workerService';
import { fetchVendorEngineers } from '../../services/vendorEngineersService';

const AssignWorker = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [booking, setBooking] = useState(null);
  const [workers, setWorkers] = useState([]);
  const [engineers, setEngineers] = useState([]);
  const [activeTab, setActiveTab] = useState('engineers');
  const [selectedAssignee, setSelectedAssignee] = useState(null);
  const [assignToSelf, setAssignToSelf] = useState(false);
  const [loading, setLoading] = useState(true);
  const [assigning, setAssigning] = useState(false);

  useLayoutEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const root = document.getElementById('root');
    const bgStyle = themeColors.backgroundGradient;

    if (html) html.style.background = bgStyle;
    if (body) body.style.background = bgStyle;
    if (root) root.style.background = bgStyle;

    return () => {
      if (html) html.style.background = '';
      if (body) body.style.background = '';
      if (root) root.style.background = '';
    };
  }, []);

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        const bookingRes = await getBookingById(id);
        if (bookingRes.booking || bookingRes.data) {
          setBooking(bookingRes.booking || bookingRes.data);
        } else {
          throw new Error('Booking not found');
        }

        const [workersRes, engineersRes] = await Promise.allSettled([
          getWorkers(),
          fetchVendorEngineers({ limit: 100 })
        ]);

        let availableWorkers = [];
        if (workersRes.status === 'fulfilled') {
          const val = workersRes.value;
          const workersList = Array.isArray(val) ? val : (val?.workers || val?.data || []);
          availableWorkers = workersList.filter((w) => {
            const status = (w.status || w.availability || '').toUpperCase();
            return (status === 'ONLINE' || status === 'ACTIVE') && !w.currentJob;
          });
        }
        setWorkers(availableWorkers);

        let availableEngineers = [];
        if (engineersRes.status === 'fulfilled') {
          const val = engineersRes.value;
          const engList = val?.data?.engineers || val?.engineers || val?.data || [];
          availableEngineers = (Array.isArray(engList) ? engList : []).filter((e) => {
            const isActive = (e.status || '').toLowerCase() === 'active';
            const isAvail = (e.availability || 'available').toLowerCase() === 'available';
            const isApproved = e.approvalStatus === 'approved' && e.isActive !== false;
            return isActive && isAvail && isApproved && Boolean(e.linkedEngineerId);
          });
        }
        setEngineers(availableEngineers);

        if (availableEngineers.length === 0 && availableWorkers.length > 0) {
          setActiveTab('workers');
        }
      } catch (error) {
        console.error('Error loading data:', error);
        toast.error('Failed to load booking or team members');
      } finally {
        setLoading(false);
      }
    };

    if (id) {
      loadData();
    }
  }, [id]);

  const handleAssign = async () => {
    if (!assignToSelf && !selectedAssignee) {
      toast.error('Please select an engineer, worker, or assign to yourself');
      return;
    }

    try {
      setAssigning(true);
      const assigneeId = assignToSelf
        ? 'SELF'
        : (selectedAssignee.linkedEngineerId || selectedAssignee.id || selectedAssignee._id);

      const response = await assignWorkerApi(id, assigneeId);

      if (response && response.success) {
        toast.success(response.message || 'Assigned successfully');
        window.dispatchEvent(new Event('vendorJobsUpdated'));
        navigate(`/vendor/booking/${id}`);
      } else {
        throw new Error(response?.message || 'Failed to assign');
      }
    } catch (error) {
      console.error('Error assigning team member:', error);
      toast.error(error.response?.data?.message || error.message || 'Failed to assign. Please try again.');
    } finally {
      setAssigning(false);
    }
  };

  if (loading || !booking) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: themeColors.backgroundGradient }}>
        <div className="flex flex-col items-center gap-3">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2" style={{ borderColor: themeColors.button }}></div>
          <p className="text-gray-600">Loading details...</p>
        </div>
      </div>
    );
  }

  const getAddressString = (addr) => {
    if (!addr) return 'Address not available';
    if (typeof addr === 'string') return addr;
    return `${addr.addressLine1 || ''}, ${addr.city || ''} ${addr.pincode || ''}`;
  };

  const activeList = activeTab === 'engineers' ? engineers : workers;

  return (
    <div className="min-h-screen pb-20" style={{ background: themeColors.backgroundGradient }}>
      <Header title="Assign Team Member" />

      <main className="px-4 py-6">
        {/* Booking Summary */}
        <div
          className="bg-white rounded-xl p-4 mb-6 shadow-md"
          style={{ boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)' }}
        >
          <h3 className="font-bold text-gray-800 mb-2">{booking.serviceName || booking.serviceId?.title || 'Service'}</h3>
          <p className="text-sm text-gray-600">{getAddressString(booking.address || booking.location)}</p>
          <p className="text-sm font-semibold mt-2" style={{ color: themeColors.button }}>
            ₹{booking.finalAmount || booking.price || 0}
          </p>
        </div>

        {/* Self Assignment Option */}
        <div className="mb-6">
          <button
            onClick={() => {
              setAssignToSelf(true);
              setSelectedAssignee(null);
            }}
            className={`w-full p-4 rounded-xl text-left transition-all ${
              assignToSelf ? 'border-2' : 'bg-white border border-gray-200'
            }`}
            style={
              assignToSelf
                ? { borderColor: themeColors.button, background: `${themeColors.button}10` }
                : { boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)' }
            }
          >
            <div className="flex items-center gap-4">
              <div
                className={`w-12 h-12 rounded-full flex items-center justify-center ${assignToSelf ? 'bg-white' : 'bg-gray-100'}`}
                style={assignToSelf ? { border: `3px solid ${themeColors.button}` } : {}}
              >
                {assignToSelf ? (
                  <FiCheck className="w-6 h-6" style={{ color: themeColors.button }} />
                ) : (
                  <FiUser className="w-6 h-6 text-gray-400" />
                )}
              </div>
              <div className="flex-1">
                <h3 className="font-bold text-gray-800">I&apos;ll do this job myself</h3>
                <p className="text-sm text-gray-600">Assign the booking to yourself</p>
              </div>
            </div>
          </button>
        </div>

        {/* Team Role Tabs */}
        <div className="grid grid-cols-2 gap-2 mb-4">
          <button
            type="button"
            onClick={() => setActiveTab('engineers')}
            className={`py-2.5 px-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 border transition-all ${
              activeTab === 'engineers' ? 'text-white border-transparent shadow-sm' : 'bg-white text-gray-700 border-gray-200'
            }`}
            style={activeTab === 'engineers' ? { background: themeColors.button } : {}}
          >
            <FiUserCheck className="w-4 h-4" />
            <span>Engineers ({engineers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('workers')}
            className={`py-2.5 px-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 border transition-all ${
              activeTab === 'workers' ? 'text-white border-transparent shadow-sm' : 'bg-white text-gray-700 border-gray-200'
            }`}
            style={activeTab === 'workers' ? { background: themeColors.button } : {}}
          >
            <FiUsers className="w-4 h-4" />
            <span>Workers ({workers.length})</span>
          </button>
        </div>

        {/* Available Engineers / Workers */}
        <div>
          <h3 className="font-bold text-gray-800 mb-3">
            {activeTab === 'engineers' ? 'Your Available Engineers' : 'Your Available Field Workers'}
          </h3>
          {activeList.length === 0 ? (
            <div
              className="bg-white rounded-xl p-6 text-center shadow-md"
              style={{ boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)' }}
            >
              <FiUser className="w-12 h-12 mx-auto mb-3 text-gray-300" />
              <p className="text-gray-600 mb-2">
                {activeTab === 'engineers' ? 'No available engineers under your account' : 'No available workers under your account'}
              </p>
              <p className="text-sm text-gray-500 mb-4">
                {activeTab === 'engineers'
                  ? 'All linked engineers are busy/offline or not linked yet'
                  : 'All workers are currently assigned or offline'}
              </p>
              <button
                onClick={() => navigate(activeTab === 'engineers' ? '/vendor/engineers' : '/vendor/workers/add')}
                className="px-4 py-2 rounded-lg font-semibold text-white text-sm"
                style={{
                  background: themeColors.button,
                  boxShadow: `0 2px 8px ${themeColors.button}40`,
                }}
              >
                {activeTab === 'engineers' ? 'Manage Engineers' : 'Add Worker'}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {activeList.map((member) => {
                const memberId = member.linkedEngineerId || member._id || member.id;
                const selectedId = selectedAssignee
                  ? (selectedAssignee.linkedEngineerId || selectedAssignee._id || selectedAssignee.id)
                  : null;
                const isSelected = selectedId === memberId;

                return (
                  <button
                    key={memberId}
                    onClick={() => {
                      setSelectedAssignee(member);
                      setAssignToSelf(false);
                    }}
                    className={`w-full p-4 rounded-xl text-left transition-all ${
                      isSelected ? 'border-2' : 'bg-white border border-gray-200'
                    }`}
                    style={
                      isSelected
                        ? { borderColor: themeColors.button, background: `${themeColors.button}10` }
                        : { boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)' }
                    }
                  >
                    <div className="flex items-center gap-4">
                      <div
                        className={`w-12 h-12 rounded-full flex items-center justify-center ${isSelected ? 'bg-white' : 'bg-gray-100'}`}
                        style={isSelected ? { border: `3px solid ${themeColors.button}` } : {}}
                      >
                        {isSelected ? (
                          <FiCheck className="w-6 h-6" style={{ color: themeColors.button }} />
                        ) : (
                          <FiUser className="w-6 h-6 text-gray-400" />
                        )}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-bold text-gray-800">{member.name}</h3>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                            {activeTab === 'engineers' ? (member.primarySkill || 'Engineer') : 'Field Worker'}
                          </span>
                        </div>
                        <p className="text-sm text-gray-600">{member.phone}</p>
                        <div className="flex flex-wrap gap-2 mt-2">
                          {member.skills?.slice(0, 2).map((skill, index) => (
                            <span
                              key={index}
                              className="px-2 py-1 rounded-lg text-xs font-medium"
                              style={{
                                background: `${themeColors.button}15`,
                                color: themeColors.button,
                              }}
                            >
                              {typeof skill === 'string' ? skill : skill.name || skill.title || 'Skill'}
                            </span>
                          ))}
                          {member.skills?.length > 2 && (
                            <span className="text-xs text-gray-500">+{member.skills.length - 2} more</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Assign Button */}
        <div className="mt-8">
          <button
            onClick={handleAssign}
            disabled={(!assignToSelf && !selectedAssignee) || assigning}
            className="w-full py-4 rounded-xl font-semibold text-white flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
            style={{
              background: themeColors.button,
              boxShadow: `0 4px 12px ${themeColors.button}40`,
            }}
          >
            {assigning ? (
              <>
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Assigning...</span>
              </>
            ) : (
              <>
                <span>Assign</span>
                <FiArrowRight className="w-5 h-5" />
              </>
            )}
          </button>
        </div>
      </main>

      <BottomNav />
    </div>
  );
};

export default AssignWorker;
