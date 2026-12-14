import React, { useLayoutEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiUser,
  FiEdit,
  FiStar,
  FiChevronRight,
  FiShield,
  FiCreditCard,
  FiFileText,
  FiMapPin,
  FiBell,
  FiHeadphones,
  FiInfo,
  FiLogOut
} from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import { useQuery } from '@tanstack/react-query';
import { engineerAuthService } from '../../../../services/authService';
import engineerService from '../../../../services/engineerService';
import useEngineerRatings from '../../hooks/useEngineerRatings';
import LogoLoader from '../../../../components/common/LogoLoader';
import PageHeader from '../../components/common/PageHeader';

const Profile = () => {
  const navigate = useNavigate();

  const { data: profileRes, isLoading: profileLoading } = useQuery({
    queryKey: ['engineerProfile'],
    queryFn: () => engineerService.getProfile(),
    staleTime: 1000 * 60 * 5, // 5 minutes
  });

  const { data: completionRes } = useQuery({
    queryKey: ['engineerProfileCompletion'],
    queryFn: () => engineerAuthService.getProfileCompletion(),
    staleTime: 1000 * 60 * 60, // 1 hour
  });

  const ratings = useEngineerRatings();

  const profile = useMemo(() => {
    if (profileRes?.success && (profileRes?.engineer || profileRes?.worker)) {
      return profileRes.engineer || profileRes.worker;
    }
    let localEngineerData = null;
    try {
      const stored = localStorage.getItem('engineerData');
      if (stored && stored !== 'undefined') {
        localEngineerData = JSON.parse(stored);
      }
    } catch (e) {
      console.error('Failed to parse engineerData from localStorage', e);
    }
    
    if (localEngineerData && Object.keys(localEngineerData).length > 0) {
      return localEngineerData;
    }
    return null;
  }, [profileRes]);

  const completion = completionRes?.success ? completionRes.data?.completionPercentage : 0;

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

  const handleLogout = async () => {
    try {
      await engineerAuthService.logout();
      toast.success('Logged out successfully');
      navigate('/engineer/login');
    } catch (error) {
      localStorage.clear();
      toast.success('Logged out successfully');
      navigate('/engineer/login');
    }
  };

  // Determine base path dynamically
  const basePath = window.location.pathname.startsWith('/engineer') ? '/engineer' : '/engineer';

  const accountMenuItems = [
    { id: 'personal', title: 'Personal Information', icon: <FiUser />, route: `${basePath}/profile/personal-info` },
    { id: 'skills', title: 'Skills & Expertise', icon: <FiStar />, route: `${basePath}/profile/skills` },
    { id: 'bank', title: 'Bank Details', icon: <FiCreditCard />, route: `${basePath}/profile/bank-details` },
    { id: 'documents', title: 'Documents', icon: <FiFileText />, route: `${basePath}/profile/documents` },
    { id: 'locations', title: 'Work Locations', icon: <FiMapPin />, route: `${basePath}/profile/work-locations` },
    { id: 'notifications', title: 'Notification Settings', icon: <FiBell />, route: `${basePath}/profile/notifications` }
  ];

  const policyMenuItems = [
    { id: 'support', title: 'Help & Support', icon: <FiHeadphones />, route: `${basePath}/profile/support` },
    { id: 'about-us', title: 'About Us', icon: <FiInfo />, route: `${basePath}/about-us` },
    { id: 'terms-services', title: 'Terms & Services', icon: <FiFileText />, route: `${basePath}/terms-services` },
    { id: 'privacy-policy', title: 'Privacy Policy', icon: <FiShield />, route: `${basePath}/privacy-policy` }
  ];

  if (profileLoading && !profile) return <LogoLoader />;
  if (!profile) return null;

  const rawId = profile.id || profile._id;
  const shortId = rawId ? rawId.substring(rawId.length - 6).toUpperCase() : 'N/A';

  const renderGroup = (items) => (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden divide-y divide-gray-100">
      {items.map((item) => (
        <button
          key={item.id}
          onClick={() => navigate(item.route)}
          className="w-full h-12 px-3 flex items-center gap-3 text-left active:bg-gray-50"
        >
          <span className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
            {React.cloneElement(item.icon, { className: 'w-4 h-4' })}
          </span>
          <span className="flex-1 min-w-0 truncate text-card font-semibold text-gray-900">{item.title}</span>
          <FiChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
        </button>
      ))}
    </div>
  );

  return (
    <div className="font-sans text-[#0F172A] bg-[#F8FCFC] min-h-screen">
      <div className="sticky top-0 z-40">
        <PageHeader
          title="Profile"
          action={
            <button
              aria-label="Edit profile"
              onClick={() => navigate(`${basePath}/profile/edit`)}
              className="p-2 -mr-2 text-gray-600 shrink-0"
            >
              <FiEdit className="w-5 h-5" />
            </button>
          }
        />
      </div>

      <main className="px-4 py-3 space-y-3">
        {/* Profile Card */}
        <div className="bg-white rounded-2xl p-3 shadow-sm border border-gray-100 flex items-center gap-3">
          <div className="w-14 h-14 rounded-full bg-teal-50 text-teal-600 flex items-center justify-center overflow-hidden shrink-0">
            {profile.profilePhoto ? (
              <img fetchPriority="low" loading="lazy" src={profile.profilePhoto} alt={profile.name} className="w-full h-full object-cover" />
            ) : (
              <FiUser className="w-6 h-6" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-title font-bold text-gray-900 leading-tight truncate">{profile.name || 'Engineer'}</h2>
            <p className="text-caption text-gray-500 font-medium mt-0.5">ID: {shortId}</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/engineer/profile/ratings')}
            className="shrink-0 flex flex-col items-end"
          >
            <span className="flex items-center gap-1 text-card font-bold text-gray-900">
              <FiStar className="w-3.5 h-3.5 text-orange-500" />
              {ratings.average.toFixed(1)}
            </span>
            <span className="text-caption text-gray-500 font-medium">{ratings.total} {ratings.total === 1 ? 'review' : 'reviews'}</span>
          </button>
        </div>

        {/* Completion Progress */}
        <div className="bg-white rounded-xl px-3 py-2.5 border border-gray-100 shadow-sm">
          <div className="flex items-center justify-between text-body font-bold">
            <h3 className="text-body font-bold text-gray-900">Profile completion</h3>
            <span className="text-teal-600">{completion}%</span>
          </div>
          <div className="mt-1.5 h-1.5 bg-gray-100 rounded-full overflow-hidden">
            <div className="h-full bg-teal-600 rounded-full" style={{ width: `${completion}%` }} />
          </div>
        </div>

        {renderGroup(accountMenuItems)}
        {renderGroup(policyMenuItems)}

        <button
          onClick={handleLogout}
          className="w-full h-11 bg-white rounded-2xl border border-red-100 shadow-sm flex items-center justify-center gap-2 text-card font-bold text-red-500 active:bg-red-50"
        >
          <FiLogOut className="w-4 h-4" />
          Logout
        </button>
      </main>
    </div>
  );
};

export default Profile;
