import React, { useState, useEffect, useLayoutEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiChevronRight, FiAlertCircle, FiClock, FiMapPin, FiBell } from 'react-icons/fi';
import { FaWallet, FaBriefcase, FaCheckCircle, FaProjectDiagram } from 'react-icons/fa';
import api from '../../../../services/api';
import workerService from '../../../../services/workerService';
const getPushService = () => import('../../../../services/pushNotificationService');
const registerFCMToken = async (...args) => (await getPushService()).registerFCMToken(...args);
import { SkeletonProfileHeader, SkeletonDashboardStats, SkeletonList } from '../../../../components/common/SkeletonLoaders';
import { useSocket } from '../../../../context/SocketContext';
import WorkerJobAlertModal from '../../components/bookings/WorkerJobAlertModal';
import { useQuery, useQueryClient } from '@tanstack/react-query';

const Dashboard = () => {
  const navigate = useNavigate();
  const socket = useSocket();
  const queryClient = useQueryClient();
  const [alertJobId, setAlertJobId] = useState(null);

  // Set white/light background for clean theme
  useLayoutEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const root = document.getElementById('root');
    const bgStyle = '#F8FCFC';

    if (html) html.style.background = bgStyle;
    if (body) body.style.background = bgStyle;
    if (root) root.style.background = bgStyle;

    return () => {
      if (html) html.style.background = '';
      if (body) body.style.background = '';
      if (root) root.style.background = '';
    };
  }, []);

  const { data: profileRes, isLoading: loadingProfile } = useQuery({
    queryKey: ['workerProfile'],
    queryFn: () => workerService.getProfile(),
    staleTime: 1000 * 60 * 5, // 5 minutes
  });

  const { data: statsRes, isLoading: loadingStats } = useQuery({
    queryKey: ['workerDashboardStats'],
    queryFn: () => workerService.getDashboardStats(),
    staleTime: 1000 * 60 * 5, // 5 minutes
  });

  // Only show skeleton if we have NO cached data and are currently fetching
  const loading = (loadingProfile && !profileRes) || (loadingStats && !statsRes);

  // The dot means unread notifications, not pending jobs
  const { data: unreadCount = 0, refetch: refetchUnread } = useQuery({
    queryKey: ['workerUnreadNotifications'],
    queryFn: async () => (await api.get('/notifications/worker')).data?.unreadCount || 0,
    refetchOnMount: 'always',
    refetchInterval: 60 * 1000,
  });

  useEffect(() => {
    const refresh = () => refetchUnread();
    window.addEventListener('workerNotificationsUpdated', refresh);
    return () => window.removeEventListener('workerNotificationsUpdated', refresh);
  }, [refetchUnread]);

  const profile = profileRes?.worker || {};
  const workerProfile = {
    name: profile.name || 'Worker',
    categories: profile.serviceCategories || (profile.serviceCategory ? [profile.serviceCategory] : []),
    address: profile.address,
  };

  const rawStats = statsRes?.data || {};
  const stats = {
    thisMonthEarnings: rawStats.totalEarnings || 0,
    pendingJobs: rawStats.activeJobs || 0,
    activeProjects: rawStats.activeProjects || 0,
    completedJobs: rawStats.completedJobs || 0,
    recentJobs: rawStats.recentJobs || []
  };

  useEffect(() => {
    registerFCMToken('worker', true).catch(err => console.error('FCM registration failed:', err));

    const handleUpdate = () => {
      queryClient.invalidateQueries(['workerDashboardStats']);
      queryClient.invalidateQueries(['workerProfile']);
    };
    window.addEventListener('workerJobsUpdated', handleUpdate);

    return () => {
      window.removeEventListener('workerJobsUpdated', handleUpdate);
    };
  }, [queryClient]);

  useEffect(() => {
    if (!socket) return;
    const handleNotification = (notif) => {
      if ((notif.type === 'booking_created' || notif.type === 'job_assigned') && notif.relatedId) {
        setAlertJobId(notif.relatedId);
      }
    };
    socket.on('notification', handleNotification);
    return () => socket.off('notification', handleNotification);
  }, [socket]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FCFC] px-4 py-4 space-y-4">
        <SkeletonProfileHeader />
        <SkeletonDashboardStats />
        <SkeletonList count={2} />
      </div>
    );
  }

  // Profile completeness check
  const isProfileIncomplete = (!workerProfile?.categories || workerProfile?.categories?.length === 0) ||
    (!workerProfile?.address || typeof workerProfile.address !== 'object' || Object.keys(workerProfile.address).length === 0);

  const formatTime = (dateString) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  };

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const workLinks = [
    { title: 'One-Time Services', text: 'View your assigned jobs', icon: FaBriefcase, route: '/worker/jobs' },
    { title: 'Long-Term Projects', text: 'Manage AMC & Maintenance', icon: FaProjectDiagram, route: '/worker/projects' }
  ];

  return (
    <div className="min-h-screen bg-[#F8FCFC] font-sans text-[#0F172A] selection:bg-teal-100">
      <header className="sticky top-0 z-40 bg-[#F8FCFC] px-4 pt-4 pb-3 flex items-center gap-3">
        <button className="w-10 h-10 rounded-full overflow-hidden border border-gray-200/80 bg-white shrink-0" onClick={() => navigate('/worker/profile')}>
          <img fetchPriority="low" loading="lazy" src="/logo/TazkYLogo_circle.png" alt="TazkY Logo" className="w-full h-full object-cover rounded-full" />
        </button>
        <div className="flex-1 min-w-0">
          <p className="text-gray-500 font-medium text-caption leading-tight">{greeting},</p>
          <h1 className="text-title font-bold text-gray-900 leading-tight truncate">{workerProfile.name.split(' ')[0]} 👋</h1>
        </div>
        <button aria-label="Notifications" className="relative p-1.5 text-gray-600" onClick={() => navigate('/worker/notifications')}>
          <FiBell className="w-5 h-5" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 border-2 border-[#F8FCFC] rounded-full"></span>
          )}
        </button>
      </header>

      <main className="px-4 pb-4 space-y-3">
        {isProfileIncomplete && (
          <div
            onClick={() => navigate('/worker/profile')}
            className="bg-[#FFF4E5] border border-[#FFE0B2] rounded-xl px-3 py-2.5 flex items-center gap-3 cursor-pointer"
          >
            <FiAlertCircle className="w-5 h-5 text-[#E65100] shrink-0" />
            <div className="flex-1 min-w-0">
              <h3 className="text-[#E65100] font-bold text-body">Complete your profile</h3>
              <p className="text-[#E65100]/80 text-caption">Required to receive jobs</p>
            </div>
            <FiChevronRight className="w-4 h-4 text-[#E65100] shrink-0" />
          </div>
        )}

        <div
          className="rounded-2xl p-4 shadow-md cursor-pointer flex items-center justify-between"
          style={{ background: 'linear-gradient(135deg, #10AFA5 0%, #0A8F86 100%)' }}
          onClick={() => navigate('/worker/wallet')}
        >
          <div className="min-w-0">
            <p className="text-white/80 text-caption font-medium">This month's earnings</p>
            <p className="text-white text-2xl font-extrabold tracking-tight leading-tight mt-0.5 truncate">
              ₹{Number(stats.thisMonthEarnings).toLocaleString()}
            </p>
          </div>
          <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center shrink-0">
            <FaWallet className="w-4 h-4 text-white" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm grid grid-cols-3 divide-x divide-gray-100 py-2.5 text-center">
          {[
            ['Jobs', stats.pendingJobs],
            ['Projects', stats.activeProjects],
            ['Done', stats.completedJobs]
          ].map(([label, value]) => (
            <div key={label}>
              <p className="text-title font-bold text-gray-900 leading-tight">{value}</p>
              <p className="text-caption text-gray-500 font-medium">{label}</p>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden divide-y divide-gray-100">
          {workLinks.map(({ title, text, icon: Icon, route }) => (
            <button key={route} type="button" onClick={() => navigate(route)} className="w-full px-3 py-2.5 flex items-center gap-3 text-left active:bg-gray-50">
              <span className="w-9 h-9 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-card font-semibold text-gray-900 truncate">{title}</span>
                <span className="block text-caption text-gray-500 truncate">{text}</span>
              </span>
              <FiChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
            </button>
          ))}
        </div>

        <div className="pt-1">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-gray-900 font-bold text-title">Recent Activity</h3>
            <button type="button" onClick={() => navigate('/worker/jobs')} className="text-teal-600 text-body font-bold">See All</button>
          </div>

          {stats.recentJobs.length > 0 ? (
            <div className="space-y-2">
              {stats.recentJobs.map(job => {
                const status = String(job?.status || 'pending').toLowerCase();
                return (
                  <div
                    key={job?._id}
                    onClick={() => navigate(`/worker/job/${job?._id}`)}
                    className="bg-white rounded-2xl p-3 border border-gray-100 shadow-sm cursor-pointer active:scale-[0.99] transition-transform"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-teal-50 rounded-xl flex items-center justify-center shrink-0">
                        {job?.serviceId?.categoryIcon ? (
                          <img fetchPriority="low" loading="lazy" src={job.serviceId.categoryIcon} alt="" className="w-5 h-5 object-contain" />
                        ) : (
                          <FaBriefcase className="w-4 h-4 text-teal-600" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-card font-bold text-gray-900 truncate">
                          {job?.serviceId?.name || job?.serviceId?.title || job?.serviceCategory || 'Service'}
                        </h4>
                        <p className="flex items-center gap-1 text-caption text-gray-500 font-medium">
                          <FiMapPin className="w-3 h-3 shrink-0" />
                          <span className="truncate">{job?.address?.city || 'Location unavailable'}</span>
                        </p>
                      </div>
                      <span className="text-card font-bold text-gray-900 shrink-0">₹{job?.finalAmount || job?.basePrice || 0}</span>
                    </div>

                    <div className="flex items-center justify-between mt-2 pt-2 border-t border-gray-50">
                      <span className="flex items-center gap-1.5 text-caption text-gray-500 font-medium">
                        <FiClock className="w-3.5 h-3.5 text-gray-400" />
                        {formatTime(job?.scheduledDate)}
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md uppercase ${
                        status === 'completed' ? 'bg-emerald-50 text-emerald-600' :
                        status === 'in_progress' ? 'bg-blue-50 text-blue-600' :
                        'bg-orange-50 text-orange-600'
                      }`}>
                        {status.replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm flex flex-col items-center text-center">
              <FaBriefcase className="w-6 h-6 text-gray-300 mb-2" />
              <h4 className="text-card font-bold text-gray-900 mb-1">No recent activity</h4>
              <p className="text-body text-gray-500">Assigned tasks will appear here</p>
            </div>
          )}
        </div>
      </main>

      <WorkerJobAlertModal
        isOpen={!!alertJobId}
        jobId={alertJobId}
        onClose={() => setAlertJobId(null)}
        onJobAccepted={(id) => {
          queryClient.invalidateQueries({ queryKey: ['workerDashboardStats'] });
          navigate(`/worker/job/${id}`);
        }}
      />
      
    </div>
  );
};

export default Dashboard;
