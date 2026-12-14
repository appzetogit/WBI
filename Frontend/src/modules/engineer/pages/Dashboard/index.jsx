import React, { useState, useEffect, useLayoutEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiChevronRight, FiAlertCircle, FiClock, FiMapPin, FiBell, FiCode, FiTool, FiUser } from 'react-icons/fi';
import { FaWallet, FaBriefcase, FaCalendarAlt, FaStar, FaFileSignature, FaBuilding, FaStore } from 'react-icons/fa';
import { BsDisplay } from 'react-icons/bs';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../../../../services/api';
import engineerService from '../../../../services/engineerService';
import { engineerAuthService } from '../../../../services/authService';
const getPushService = () => import('../../../../services/pushNotificationService');
const registerFCMToken = async (...args) => (await getPushService()).registerFCMToken(...args);
;
import { SkeletonProfileHeader, SkeletonDashboardStats, SkeletonList } from '../../../../components/common/SkeletonLoaders';
import OptimizedImage from '../../../../components/common/OptimizedImage';
import { useSocket } from '../../../../context/SocketContext';
import useEngineerRatings from '../../hooks/useEngineerRatings';
import WorkerJobAlertModal from '../../components/bookings/WorkerJobAlertModal';

const Dashboard = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const socket = useSocket();

  const [activeTab, setActiveTab] = useState('New Jobs');
  const [alertJobId, setAlertJobId] = useState(null);
  const [incomingJob, setIncomingJob] = useState(null);

  // Queries
  const { data: profileRes, isLoading: profileLoading } = useQuery({
    queryKey: ['engineerProfile'],
    queryFn: () => engineerService.getProfile(),
    staleTime: 1000 * 60 * 5, // 5 minutes
  });

  const { data: statsRes, isLoading: statsLoading } = useQuery({
    queryKey: ['engineerDashboardStats'],
    refetchOnMount: 'always',
    queryFn: () => engineerService.getDashboardStats(),
    staleTime: 1000 * 30, // 30 seconds
  });

  const { data: completionRes, isLoading: completionLoading } = useQuery({
    queryKey: ['engineerProfileCompletion'],
    refetchOnMount: 'always',
    queryFn: () => engineerAuthService.getProfileCompletion(),
    staleTime: 1000 * 60 * 60, // 1 hour
  });

  const { data: projectsRes, isLoading: projectsLoading } = useQuery({
    queryKey: ['engineerProjectsDashboard', 'In Progress'],
    refetchOnMount: 'always',
    queryFn: async () => {
      const res = await api.get('/engineers/projects?status=In Progress&page=1&limit=3');
      return res.data;
    },
    staleTime: 1000 * 30, // 30 seconds
  });

  const ratings = useEngineerRatings();

  const { data: unreadCount = 0, refetch: refetchUnread } = useQuery({
    queryKey: ['engineerUnreadNotifications'],
    queryFn: async () => (await api.get('/notifications/engineer')).data?.unreadCount || 0,
    refetchOnMount: 'always',
    refetchInterval: 60 * 1000,
  });

  // New notifications announce themselves; refresh the dot straight away.
  useEffect(() => {
    const refresh = () => refetchUnread();
    window.addEventListener('workerNotificationsUpdated', refresh);
    return () => window.removeEventListener('workerNotificationsUpdated', refresh);
  }, [refetchUnread]);

  // Derived State
  const workerProfile = useMemo(() => {
    if (profileRes?.success && (profileRes?.engineer || profileRes?.worker)) {
      const profile = profileRes.engineer || profileRes.worker;
      return {
        name: profile.name || 'Engineer Name',
        photo: profile.profilePhoto || null,
        categories: profile.serviceCategories || (profile.serviceCategory ? [profile.serviceCategory] : []),
        address: profile.address,
        status: profile.status || 'OFFLINE',
        rating: profile.rating || 0
      };
    }
    return { name: 'Engineer Name', photo: null, categories: [], address: null, status: 'OFFLINE', rating: 0 };
  }, [profileRes]);

  const stats = useMemo(() => {
    if (statsRes?.success) {
      const { totalEarnings, activeJobs, activeProjects, completedJobs, recentJobs } = statsRes.data;
      return {
        thisMonthEarnings: totalEarnings || 0,
        pendingJobs: activeJobs || 0,
        activeProjects: activeProjects || 0,
        completedJobs: completedJobs || 0,
        recentJobs: recentJobs || []
      };
    }
    return { pendingJobs: 0, activeProjects: 0, completedJobs: 0, thisMonthEarnings: 0, recentJobs: [] };
  }, [statsRes]);

  const profileCompletion = completionRes?.success ? (completionRes.data?.completionPercentage || 0) : 0;

  const activeProjectsList = useMemo(() => {
    return projectsRes?.success ? (projectsRes.data || []) : [];
  }, [projectsRes]);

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

  useEffect(() => {
    registerFCMToken('engineer', true).catch(() => {});

    const handleUpdate = () => {
      queryClient.invalidateQueries({ queryKey: ['engineerDashboardStats'] });
    };
    const events = ['workerJobsUpdated', 'engineerJobsUpdated'];
    events.forEach((name) => window.addEventListener(name, handleUpdate));

    return () => {
      events.forEach((name) => window.removeEventListener(name, handleUpdate));
    };
  }, [queryClient]);

  useEffect(() => {
    if (!socket) return;
    
    const handleNewDigitalJob = (data) => {
      setIncomingJob(data);
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
      queryClient.invalidateQueries({ queryKey: ['engineerDashboardStats'] });
    };

    socket.on('new_digital_job', handleNewDigitalJob);

    return () => {
      socket.off('new_digital_job', handleNewDigitalJob);
    };
  }, [socket, queryClient]);

  const handleAcceptIncomingJob = async () => {
    if (!incomingJob) return;
    try {
      await engineerService.acceptDigitalJob(incomingJob.jobId);
      import('react-hot-toast').then(m => m.default.success('Job accepted!'));
      setIncomingJob(null);
      queryClient.invalidateQueries({ queryKey: ['engineerDashboardStats'] });
    } catch (err) {
      import('react-hot-toast').then(m => m.default.error('Failed to accept job'));
    }
  };

  const handleRejectIncomingJob = async () => {
    if (!incomingJob) return;
    try {
      await engineerService.rejectDigitalJob(incomingJob.jobId);
      setIncomingJob(null);
      queryClient.invalidateQueries({ queryKey: ['engineerDashboardStats'] });
    } catch (err) {
      import('react-hot-toast').then(m => m.default.error('Failed to reject job'));
    }
  };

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

  // Only show skeleton if we have NO cached data and are currently fetching
  if ((profileLoading && !profileRes) || (statsLoading && !statsRes)) {
    return (
      <div className="min-h-screen bg-[#F8FCFC] px-4 py-6 space-y-6">
        <SkeletonProfileHeader />
        <SkeletonDashboardStats />
        <SkeletonList count={2} />
      </div>
    );
  }

  const formatTime = (dateString) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  };

  const tabs = [
    { id: 'New Jobs', label: 'New Jobs' },
    { id: 'Active Projects', label: 'Active' },
    { id: 'Invites', label: 'Invites' },
    { id: 'Applied', label: 'Applied' }
  ];

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const isOnline = workerProfile?.status === 'ONLINE';

  const toggleAvailability = async () => {
    try {
      const newStatus = isOnline ? 'OFFLINE' : 'ONLINE';
      await engineerService.updateProfile({ status: newStatus });
      queryClient.invalidateQueries({ queryKey: ['engineerProfile'] });
      import('react-hot-toast').then(m => m.default.success(`You are now ${newStatus === 'ONLINE' ? 'Available' : 'Unavailable'} for work!`));
    } catch (err) {
      import('react-hot-toast').then(m => m.default.error('Failed to update status'));
    }
  };

  const quickActions = [
    { icon: FaCalendarAlt, label: 'Schedule', color: 'text-blue-500', bg: 'bg-blue-50', route: '/engineer/schedule' },
    { icon: FaBuilding, label: 'B2B Jobs', color: 'text-cyan-600', bg: 'bg-cyan-50', route: '/engineer/b2b-jobs' },
    { icon: FaStore, label: 'Vendor Jobs', color: 'text-indigo-600', bg: 'bg-indigo-50', route: '/engineer/ops-jobs' },
    { icon: FaWallet, label: 'Earnings', color: 'text-emerald-500', bg: 'bg-emerald-50', route: '/engineer/wallet' },
    { icon: FaFileSignature, label: 'Proposals', color: 'text-purple-500', bg: 'bg-purple-50', route: '/engineer/proposals' },
    { icon: FaStar, label: `Reviews ${ratings.average.toFixed(1)}`, color: 'text-orange-500', bg: 'bg-orange-50', route: '/engineer/profile/ratings' }
  ];

  return (
    <div className="min-h-screen bg-[#F8FCFC] font-sans text-[#0F172A] pb-20">
      
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-[#F8FCFC] px-4 pt-4 pb-3 flex items-center gap-3">
        <button className="w-10 h-10 rounded-full overflow-hidden border border-gray-200/80 bg-white shrink-0" onClick={() => navigate('/engineer/dashboard')}>
          <img fetchPriority="low" loading="lazy" src="/logo/TazkYLogo_circle.png" alt="TazkY Logo" className="w-full h-full object-cover rounded-full" />
        </button>
        <div className="flex-1 min-w-0">
          <p className="text-gray-500 font-medium text-caption leading-tight">{greeting},</p>
          <h1 className="text-title font-bold text-gray-900 leading-tight truncate">
            {workerProfile?.name ? workerProfile.name.split(' ')[0] : 'Engineer'} 👋
          </h1>
        </div>
        <button aria-label="Notifications" className="relative p-1.5 text-gray-600" onClick={() => navigate('/engineer/notifications')}>
          <FiBell className="w-5 h-5" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 border-2 border-[#F8FCFC] rounded-full"></span>
          )}
        </button>
      </header>

      <main className="px-4 space-y-3">

        {/* Complete Your Profile Warning */}
        {profileCompletion < 100 && (
          <div
            onClick={() => navigate('/engineer/profile')}
            className="bg-[#FFF4E5] border border-[#FFE0B2] rounded-xl px-3 py-2.5 flex items-center gap-3 cursor-pointer"
          >
            <FiAlertCircle className="w-5 h-5 text-[#E65100] shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[#E65100] font-bold text-body truncate">Complete your profile</h3>
                <span className="font-bold text-body text-[#E65100]">{profileCompletion}%</span>
              </div>
              <div className="mt-1.5 h-1 rounded-full bg-[#FFE0B2] overflow-hidden">
                <div className="h-full bg-[#E65100] rounded-full" style={{ width: `${profileCompletion}%` }}></div>
              </div>
            </div>
            <FiChevronRight className="w-4 h-4 text-[#E65100] shrink-0" />
          </div>
        )}

        {/* This Month's Overview */}
        <div
          className="rounded-2xl p-4 shadow-md cursor-pointer"
          style={{ background: 'linear-gradient(135deg, #111827 0%, #1e293b 100%)' }}
          onClick={() => navigate('/engineer/wallet')}
        >
          <div className="flex items-center justify-between">
            <div className="min-w-0">
              <p className="text-gray-400 text-caption font-medium">This month's earnings</p>
              <p className="text-white text-2xl font-extrabold tracking-tight leading-tight mt-0.5 truncate">
                ₹{Number(stats?.thisMonthEarnings || 0).toLocaleString()}
              </p>
            </div>
            <div className="w-9 h-9 rounded-full bg-teal-500/20 flex items-center justify-center shrink-0">
              <FaWallet className="w-4 h-4 text-teal-400" />
            </div>
          </div>
          <div className="grid grid-cols-3 divide-x divide-gray-700 border-t border-gray-700 mt-3 pt-3 text-center">
            {[
              { label: 'Jobs', value: stats?.pendingJobs },
              { label: 'Projects', value: stats?.activeProjects },
              { label: 'Completed', value: stats?.completedJobs }
            ].map((item) => (
              <div key={item.label}>
                <p className="text-title font-bold text-white leading-tight">{item.value || 0}</p>
                <p className="text-gray-400 text-caption font-medium">{item.label}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Availability */}
        <button
          type="button"
          role="switch"
          aria-checked={isOnline}
          onClick={toggleAvailability}
          className="w-full bg-white border border-gray-100 shadow-sm rounded-xl px-3 py-2.5 flex items-center gap-3 text-left"
        >
          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${isOnline ? 'bg-teal-500' : 'bg-gray-300'}`}></span>
          <span className="flex-1 text-body font-bold text-gray-900">
            {isOnline ? 'Available for work' : 'Unavailable (busy)'}
          </span>
          <span className={`w-10 h-6 rounded-full p-0.5 flex shrink-0 transition-colors ${isOnline ? 'bg-teal-600 justify-end' : 'bg-gray-300 justify-start'}`}>
            <span className="w-5 h-5 rounded-full bg-white shadow"></span>
          </span>
        </button>

        {/* Quick Actions */}
        <div className="grid grid-cols-3 gap-2">
          {quickActions.map(({ icon: Icon, label, color, bg, route }) => (
            <button
              key={route}
              onClick={() => navigate(route)}
              className="bg-white border border-gray-100 shadow-sm rounded-xl py-2.5 flex flex-col items-center gap-1.5 active:scale-95 transition-transform"
            >
              <span className={`w-9 h-9 rounded-lg flex items-center justify-center ${bg}`}>
                <Icon className={`w-4 h-4 ${color}`} />
              </span>
              <span className="text-caption font-bold text-gray-700">{label}</span>
            </button>
          ))}
        </div>

        {/* Tabs Section */}
        <div>
          <div className="flex border-b border-gray-200">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 py-2.5 text-body font-bold whitespace-nowrap relative ${
                  activeTab === tab.id ? 'text-teal-600' : 'text-gray-400'
                }`}
              >
                {tab.label}
                {activeTab === tab.id && (
                  <div className="absolute bottom-0 left-0 w-full h-[3px] bg-teal-600 rounded-t-full"></div>
                )}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          <div className="pt-3 space-y-3">
            {activeTab === 'New Jobs' && (
              <>
                {stats?.recentJobs && stats.recentJobs.length > 0 ? (
                  stats.recentJobs.map((job) => {
                    const isOpsJob = !!job.isOpsJob;
                    const isDigital = !!job.isDigital;
                    const isB2BJob = !!job.isB2BJob;
                    const jobTitle = isOpsJob
                      ? (job.serviceId?.title || job.serviceId?.name || 'Vendor job')
                      : (job?.serviceId?.name || job?.serviceId?.title || job?.serviceCategory || 'Service Task');
                    const clientName = isOpsJob
                      ? (job?.userId?.name || 'Vendor client')
                      : isDigital
                      ? (job?.address?.city || 'Digital Client')
                      : isB2BJob
                      ? (job?.userId?.name || 'B2B Customer')
                      : (job?.userId?.name || 'Onsite Customer');
                    const priceDisplay = isDigital
                      ? `₹${Number(job?.basePrice || 0).toLocaleString()} - ₹${Number(job?.finalAmount || 0).toLocaleString()}`
                      : `₹${Number(job?.finalAmount || job?.basePrice || 0).toLocaleString()}`;
                    
                    const displayDate = job?.scheduledDate || job?.createdAt
                      ? new Date(job.scheduledDate || job.createdAt).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })
                      : 'N/A';

                    const JobIcon = isOpsJob ? FaStore : isDigital ? FiCode : isB2BJob ? FaBuilding : FiTool;

                    return (
                      <div 
                        key={job?._id || Math.random()} 
                        onClick={() => {
                          if (isOpsJob) navigate(`/engineer/ops-jobs/${job._id}`);
                          else if (isDigital) navigate('/engineer/projects');
                          else if (isB2BJob) navigate(`/engineer/b2b-jobs/${job._id}`);
                          else navigate(`/engineer/job/${job?._id}`);
                        }}
                        className="bg-white rounded-2xl p-3 shadow-sm border border-gray-100 cursor-pointer active:scale-[0.99] transition-transform"
                      >
                        <div className="flex gap-3">
                          <div className="w-10 h-10 rounded-xl bg-teal-50 flex items-center justify-center shrink-0">
                            <JobIcon className="w-4 h-4 text-teal-600" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between mb-1">
                              <span className={`text-white text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider ${isOpsJob ? 'bg-indigo-500' : isDigital ? 'bg-indigo-500' : isB2BJob ? 'bg-cyan-600' : 'bg-teal-500'}`}>
                                {isOpsJob ? 'Vendor' : isDigital ? 'Digital' : isB2BJob ? 'B2B' : 'Onsite'}
                              </span>
                              <span className="text-gray-400 text-xs font-medium">{displayDate}</span>
                            </div>
                            <h3 className="font-bold text-gray-900 text-card mb-0.5 truncate">
                              {jobTitle}
                            </h3>
                            <div className="flex items-center gap-1.5 mb-2 text-gray-500 text-xs font-medium truncate">
                              <FiUser className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{clientName}</span>
                            </div>
                            
                            <div className="flex items-center justify-between pt-2 border-t border-gray-50">
                              <div className="flex items-center gap-3 text-xs font-medium text-gray-500">
                                <span>{priceDisplay}</span>
                              </div>
                              <div className="flex items-center gap-1">
                                <span className={`text-xs font-bold px-2 py-1 rounded-md capitalize ${isDigital ? 'text-indigo-600 bg-indigo-50' : 'text-teal-600 bg-teal-50'}`}>
                                  {String(job?.status || 'New').replace(/_/g, ' ').toLowerCase()}
                                </span>
                                <FiChevronRight className="w-4 h-4 text-gray-400" />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm flex flex-col items-center justify-center text-center">
                    <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mb-2">
                      <FaBriefcase className="text-gray-300 text-2xl" />
                    </div>
                    <h4 className="text-gray-900 font-bold mb-1">No Jobs Found</h4>
                    <p className="text-gray-500 text-sm max-w-[200px]">You have no recent jobs assigned</p>
                  </div>
                )}
              </>
            )}

            {activeTab === 'New Jobs' && stats?.recentJobs?.length > 0 && (
              <button className="w-full py-1 text-teal-600 text-body font-bold" onClick={() => navigate('/engineer/jobs')}>
                View all jobs
              </button>
            )}

            {activeTab !== 'New Jobs' && (
              <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm flex flex-col items-center justify-center text-center">
                <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mb-2">
                  <FaBriefcase className="text-gray-300 text-2xl" />
                </div>
                <h4 className="text-gray-900 font-bold mb-1">No Activity Found</h4>
                <p className="text-gray-500 text-sm max-w-[200px]">Check back later for updates</p>
              </div>
            )}
          </div>
        </div>

        {/* Projects In Progress Section */}
        <div className="pt-2">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-gray-900 font-bold text-title">Projects In Progress</h3>
            <button className="text-teal-600 text-body font-bold" onClick={() => navigate('/engineer/projects')}>View All</button>
          </div>

          {projectsLoading ? (
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 animate-pulse h-36"></div>
          ) : activeProjectsList.length > 0 ? (
            <div className="space-y-4">
              {activeProjectsList.map((project) => {
                const dueDateDisplay = project.dueDate 
                  ? new Date(project.dueDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                  : 'N/A';

                return (
                  <div key={project.projectId} className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
                    <div className="flex items-start gap-4 mb-4">
                      <div className="w-12 h-12 rounded-xl bg-teal-50 flex items-center justify-center shrink-0">
                        <BsDisplay className="w-5 h-5 text-teal-600" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="font-bold text-gray-900 text-[15px] mb-1 truncate">{project.projectName}</h4>
                        <div className="flex items-center gap-1.5 text-gray-500 text-xs font-medium truncate">
                          <FiMapPin className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{project.clientName}</span>
                        </div>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="mb-4">
                      <div className="flex justify-between items-end mb-2">
                        <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden flex-1 mr-3">
                          <div className="h-full bg-teal-500 rounded-full" style={{ width: `${project.progress || 0}%` }}></div>
                        </div>
                        <span className="text-gray-900 font-bold text-sm leading-none">{project.progress || 0}%</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-4 border-t border-gray-50">
                      <span className="text-gray-500 text-xs font-medium">Due Date: {dueDateDisplay}</span>
                      <button 
                        onClick={() => navigate(`/engineer/projects/${project.projectId}`)}
                        className="text-teal-600 font-bold text-xs border border-teal-600 px-3 py-1.5 rounded-lg hover:bg-teal-50 transition-colors"
                      >
                        View Details
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm flex flex-col items-center justify-center text-center">
              <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mb-2">
                <BsDisplay className="text-gray-300 text-2xl" />
              </div>
              <h4 className="text-gray-900 font-bold mb-1">No Projects in Progress</h4>
              <p className="text-gray-500 text-sm max-w-[200px]">You have no active projects at the moment</p>
            </div>
          )}
        </div>

      </main>

      <WorkerJobAlertModal
        isOpen={!!alertJobId}
        jobId={alertJobId}
        onClose={() => setAlertJobId(null)}
        onJobAccepted={(id) => {
          queryClient.invalidateQueries({ queryKey: ['engineerDashboardStats'] });
          navigate(`/engineer/job/${id}`);
        }}
      />
      
      {/* Uber-style Incoming Digital Job Modal */}
      {incomingJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl animate-in slide-in-from-bottom-10 duration-300">
            <div className="p-6 bg-gradient-to-br from-indigo-600 to-indigo-800 text-white text-center">
              <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-3">
                <FaBriefcase className="w-8 h-8 text-white" />
              </div>
              <h3 className="text-xl font-bold mb-1">New Job Request</h3>
              <p className="text-indigo-100 text-sm">From {incomingJob.vendorName}</p>
            </div>
            <div className="p-6">
              <h4 className="text-lg font-bold text-gray-900 mb-2">{incomingJob.title}</h4>
              <div className="flex flex-col gap-2 mb-6">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-500">Budget:</span>
                  <span className="font-bold text-gray-900">₹{incomingJob.budget?.min} - ₹{incomingJob.budget?.max}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-500">Duration:</span>
                  <span className="font-bold text-gray-900">{incomingJob.duration?.value} {incomingJob.duration?.unit}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-500">Priority:</span>
                  <span className={`font-bold ${incomingJob.priority === 'Urgent' ? 'text-red-500' : 'text-orange-500'}`}>{incomingJob.priority}</span>
                </div>
              </div>
              <div className="flex gap-3">
                <button 
                  onClick={handleRejectIncomingJob}
                  className="flex-1 py-3 px-4 rounded-xl border border-gray-200 text-gray-600 font-bold hover:bg-gray-50 active:scale-95 transition-all"
                >
                  Decline
                </button>
                <button 
                  onClick={handleAcceptIncomingJob}
                  className="flex-1 py-3 px-4 rounded-xl bg-indigo-600 text-white font-bold hover:bg-indigo-700 shadow-md shadow-indigo-200 active:scale-95 transition-all"
                >
                  Accept
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default Dashboard;
