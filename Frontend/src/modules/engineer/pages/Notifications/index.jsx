import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiBell, FiCheck, FiBriefcase, FiChevronRight, FiTrash2, FiX } from 'react-icons/fi';
import { workerTheme as themeColors } from '../../../../theme';
import PageHeader from '../../components/common/PageHeader';
import TabStrip from '../../components/common/TabStrip';
import engineerService from '../../../../services/engineerService';
import { toast } from 'react-hot-toast';

const Notifications = () => {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const fetchNotifications = async () => {
    try {
      setLoading(true);
      const response = await engineerService.getNotifications();
      if (response.success) {
        setNotifications(response.data);
      }
      setLoading(false);
    } catch (error) {
      console.error('Error fetching notifications:', error);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();

    const handleUpdate = () => {
      fetchNotifications();
    };
    window.addEventListener('workerNotificationsUpdated', handleUpdate);

    return () => {
      window.removeEventListener('workerNotificationsUpdated', handleUpdate);
    };
  }, []);

  const handleMarkAsRead = async (id) => {
    try {
      const response = await engineerService.markNotificationAsRead(id);
      if (response.success) {
        setNotifications(notifications.map(n =>
          n._id === id ? { ...n, isRead: true } : n
        ));
      }
    } catch (error) {
      console.error('Error marking as read:', error);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const response = await engineerService.markAllNotificationsAsRead();
      if (response.success) {
        setNotifications(notifications.map(n => ({ ...n, isRead: true })));
        toast.success('All marked as read');
      }
    } catch (error) {
      console.error('Error marking all as read:', error);
      toast.error('Failed to mark all as read');
    }
  };

  const handleDelete = async (e, id) => {
    e.stopPropagation();
    try {
      const response = await engineerService.deleteNotification(id);
      if (response.success) {
        setNotifications(prev => prev.filter(n => n._id !== id));
        toast.success('Notification removed');
      }
    } catch (err) {
      console.error('Delete failed', err);
      toast.error('Failed to delete');
    }
  };

  const handleClearAll = () => {
    if (notifications.length === 0) return;
    setShowClearConfirm(true);
  };

  const confirmClearAll = async () => {
    try {
      const response = await engineerService.deleteAllNotifications();
      if (response.success) {
        setNotifications([]);
        toast.success('All notifications cleared');
      }
      setShowClearConfirm(false);
    } catch (error) {
      console.error('Failed to clear', error);
      toast.error('Failed to clear');
      setShowClearConfirm(false);
    }
  };

  const filteredNotifications = notifications.filter(notif => {
    if (filter === 'all') return true;
    // Simple filter since actual notification types might vary
    if (filter === 'job') return notif.type?.toLowerCase().includes('job') || notif.type?.toLowerCase().includes('booking');
    if (filter === 'payment') return notif.type?.toLowerCase().includes('payment');
    return true;
  });

  const getNotificationIcon = (type = '') => {
    const t = type.toLowerCase();
    if (t.includes('job') || t.includes('booking')) return <FiBriefcase className="w-5 h-5" />;
    if (t.includes('payment')) return <span className="text-lg font-bold">₹</span>;
    return <FiBell className="w-5 h-5" />;
  };

  const getNotificationColor = (type = '') => {
    const t = type.toLowerCase();
    if (t.includes('job') || t.includes('booking')) return '#3B82F6';
    if (t.includes('payment')) return '#10B981';
    return themeColors.button;
  };

  const formatTime = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="min-h-screen bg-[#F8FCFC]">
      <div className="sticky top-0 z-30">
        <PageHeader title="Notifications" onBack={() => navigate(-1)} />
        <TabStrip
          tabs={[{ id: 'all', label: 'All' }, { id: 'job', label: 'Jobs' }, { id: 'payment', label: 'Payments' }]}
          active={filter}
          onChange={setFilter}
        />
      </div>

      <main className="px-4 py-3">
        {/* Action Buttons */}
        {notifications.length > 0 && (
          <div className="flex justify-end gap-4 mb-2">
            {notifications.some(n => !n.isRead) && (
              <button
                onClick={handleMarkAllRead}
                className="text-xs font-bold uppercase tracking-wider text-gray-500 hover:text-gray-800 transition-colors"
              >
                Mark Read
              </button>
            )}
            <button
              onClick={handleClearAll}
              className="text-xs font-bold uppercase tracking-wider text-red-500 hover:text-red-700 transition-colors flex items-center gap-1"
            >
              <FiTrash2 className="w-3 h-3" /> Clear All
            </button>
          </div>
        )}

        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="bg-white rounded-2xl p-4 shadow-sm border border-slate-50 animate-pulse">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-slate-100 shrink-0"></div>
                  <div className="flex-1 space-y-3 py-1">
                    <div className="flex justify-between items-start">
                      <div className="h-4 w-32 bg-slate-100 rounded"></div>
                      <div className="h-3 w-16 bg-slate-100 rounded"></div>
                    </div>
                    <div className="space-y-2">
                      <div className="h-3 w-full bg-slate-100 rounded"></div>
                      <div className="h-3 w-2/3 bg-slate-100 rounded"></div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mb-4">
              <FiBell className="w-8 h-8 text-gray-400" />
            </div>
            <h3 className="text-gray-900 font-bold text-lg mb-1">No notifications</h3>
            <p className="text-gray-500 text-sm max-w-xs">You'll see notifications here when you receive job assignments or payments.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredNotifications.map((notif) => {
              const iconColor = getNotificationColor(notif.type);
              const isUnread = !notif.isRead;

              return (
                <div
                  key={notif._id}
                  className={`bg-white rounded-2xl border shadow-sm p-3 flex items-start gap-3 ${isUnread ? 'border-teal-200' : 'border-gray-100'}`}
                >
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      background: isUnread ? iconColor : '#F3F4F6',
                      color: isUnread ? '#FFFFFF' : '#9CA3AF'
                    }}
                  >
                    {getNotificationIcon(notif.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className={`text-body leading-snug ${isUnread ? 'font-bold text-gray-900' : 'font-semibold text-gray-600'}`}>
                      {notif.title}
                    </h4>
                    <p className="text-body text-gray-500 leading-snug">{notif.message}</p>
                    <div className="mt-1 flex items-center gap-3">
                      <span className="text-caption text-gray-400">{formatTime(notif.createdAt)}</span>
                      {notif.relatedId && notif.relatedType === 'booking' && (
                        <button
                          onClick={() => navigate(`/engineer/job/${notif.relatedId}`)}
                          className="text-caption font-bold text-teal-600 flex items-center gap-0.5"
                        >
                          View Job <FiChevronRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      onClick={(e) => handleDelete(e, notif._id)}
                      className="p-1.5 rounded-full bg-gray-50 text-gray-400"
                      aria-label="Delete"
                    >
                      <FiX className="w-3.5 h-3.5" />
                    </button>
                    {isUnread && (
                      <button
                        onClick={() => handleMarkAsRead(notif._id)}
                        className="p-1.5 rounded-full bg-teal-50 text-teal-600"
                        aria-label="Mark as read"
                      >
                        <FiCheck className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      

      {/* Confirmation Modal */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white w-full max-w-sm rounded-2xl p-6 shadow-xl animate-scale-in">
            <div className="flex flex-col items-center text-center mb-6">
              <div className="w-12 h-12 bg-red-50 rounded-full flex items-center justify-center mb-4">
                <FiTrash2 className="w-6 h-6 text-red-500" />
              </div>
              <h3 className="text-xl font-bold text-gray-900">Clear All Notifications?</h3>
              <p className="text-sm text-gray-500 mt-2">This action cannot be undone.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setShowClearConfirm(false)}
                className="py-3 rounded-xl font-bold text-gray-500 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmClearAll}
                className="py-3 rounded-xl font-bold text-white bg-red-500 shadow-lg shadow-red-500/30 active:scale-95 transition-all"
              >
                Yes, Clear All
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Notifications;
