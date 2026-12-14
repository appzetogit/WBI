import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { themeColors } from '../../../../theme';
import { userAuthService } from '../../../../services/authService';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { motion } from 'framer-motion';
import {
  FiArrowLeft,
  FiUser,
  FiEdit3,
  FiClipboard,
  FiHeadphones,
  FiFileText,
  FiStar,
  FiMapPin,
  FiCreditCard,
  FiSettings,
  FiChevronRight,
  FiBell,
  FiShoppingBag,
  FiLogOut,
  FiGift,
  FiShield,
  FiZap,
  FiCheckCircle,
  FiInfo
} from 'react-icons/fi';
import { MdAccountBalanceWallet } from 'react-icons/md';
import ConfirmDialog from '../../../../components/common/ConfirmDialog';

const Account = () => {
  const navigate = useNavigate();
  const [userProfile, setUserProfile] = useState({
    name: 'Verified Customer',
    phone: '',
    email: '',
    isPhoneVerified: false,
    isEmailVerified: false,
    walletBalance: 0,
    plans: null
  });
  const [isLoading, setIsLoading] = useState(true);
  const [confirmLogout, setConfirmLogout] = useState(false);

  // Fetch user profile from database
  useEffect(() => {
    const fetchProfile = async () => {
      try {
        // First check localStorage
        const storedUserData = localStorage.getItem('userData');
        if (storedUserData) {
          const userData = JSON.parse(storedUserData);
          setUserProfile({
            name: userData.name || 'Verified Customer',
            phone: userData.phone || '',
            email: userData.email || '',
            isPhoneVerified: userData.isPhoneVerified || false,
            isEmailVerified: userData.isEmailVerified || false,
            profilePhoto: userData.profilePhoto || '',
            walletBalance: userData.wallet?.balance ?? 0
          });
        }

        // Fetch fresh data from API
        const response = await userAuthService.getProfile();
        if (response.success && response.user) {
          setUserProfile({
            name: response.user.name || 'Verified Customer',
            phone: response.user.phone || '',
            email: response.user.email || '',
            isPhoneVerified: response.user.isPhoneVerified || false,
            isEmailVerified: response.user.isEmailVerified || false,
            profilePhoto: response.user.profilePhoto || '',
            walletBalance: response.user.wallet?.balance ?? 0,
            plans: response.user.plans
          });
        }
      } catch (error) {
        // Use localStorage data if API fails
        const storedUserData = localStorage.getItem('userData');
        if (storedUserData) {
          const userData = JSON.parse(storedUserData);
          setUserProfile({
            name: userData.name || 'Verified Customer',
            phone: userData.phone || '',
            email: userData.email || '',
            isPhoneVerified: userData.isPhoneVerified || false,
            isEmailVerified: userData.isEmailVerified || false
          });
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchProfile();
  }, []);

  // Format phone number for display
  const formatPhoneNumber = (phone) => {
    if (!phone) return '';
    if (phone.startsWith('+91')) return phone;
    if (phone.length === 10) return `+91 ${phone}`;
    return phone;
  };

  // Get initials for avatar
  const getInitials = () => {
    if (userProfile.name && userProfile.name !== 'Verified Customer') {
      const names = userProfile.name.split(' ');
      if (names.length >= 2) {
        return (names[0][0] + names[1][0]).toUpperCase();
      }
      return names[0][0].toUpperCase();
    }
    if (userProfile.phone) {
      return userProfile.phone.slice(-2);
    }
    return 'VC';
  };

  const handleLogout = async () => {
    try {
      await userAuthService.logout();
      toast.success('Logged out successfully');
      navigate('/user/login');
    } catch (error) {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('userData');
      toast.success('Logged out successfully');
      navigate('/user/login');
    }
  };

  const MenuItem = ({ icon: Icon, label, onClick, color = "text-gray-900", badge, value }) => (
    <button
      type="button"
      onClick={onClick}
      className="w-full h-14 flex items-center justify-between px-4 text-left active:bg-gray-50 transition-colors"
    >
      <div className="flex items-center gap-3">
        <Icon className={`w-5 h-5 ${color === 'text-red-500' ? 'text-red-500' : 'text-brand'}`} />
        <span className={`text-card font-semibold ${color}`}>{label}</span>
      </div>
      <div className="flex items-center gap-2">
        {value && <span className="text-card font-bold text-brand">{value}</span>}
        {badge && (
          <span className="px-2 py-0.5 bg-red-100 text-red-600 text-caption font-bold rounded-full">
            {badge}
          </span>
        )}
        <FiChevronRight className="w-4 h-4 text-gray-300" />
      </div>
    </button>
  );

  // A card of related rows, separated by dividers
  const menuGroupClass = 'bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-100 overflow-hidden';

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.05 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 10 },
    visible: { opacity: 1, y: 0 }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="bg-[#F7F7FB] relative min-h-screen -mb-24 pb-24">
      <div className="relative z-10">
        {/* The customer's details, on a soft tint that fades into the page */}
        <header className="bg-gradient-to-b from-[#DDF3F1] to-[#F7F7FB] px-5 pt-7 pb-2">
          <div className="flex items-center gap-3 max-w-lg mx-auto">
            {userProfile.profilePhoto ? (
              <img src={userProfile.profilePhoto}
                alt={userProfile.name}
                className="w-16 h-16 shrink-0 rounded-full object-cover border-2 border-white shadow-sm"
              />
            ) : (
              <div className="w-16 h-16 shrink-0 rounded-full bg-[#10AFA5] text-white border-2 border-white shadow-sm flex items-center justify-center font-bold text-title">
                {getInitials()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h1 className="text-title leading-snug font-bold text-[#0F172A] truncate">{userProfile.name}</h1>
              <p className="text-body text-slate-500 truncate">
                {userProfile.phone ? formatPhoneNumber(userProfile.phone) : userProfile.email || 'No contact linked'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/user/update-profile')}
              aria-label="Edit profile"
              className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center bg-white text-brand shadow-sm active:scale-95 transition-transform"
            >
              <FiEdit3 className="w-4 h-4" />
            </button>
          </div>
        </header>

        <motion.main
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="px-4 pt-4 pb-4 max-w-lg mx-auto space-y-3"
        >
          {/* Menu Items */}
          <motion.div variants={itemVariants} className={menuGroupClass}>
            <MenuItem icon={FiMapPin} label="My Addresses" onClick={() => navigate('/user/manage-addresses')} />
            <MenuItem
              icon={MdAccountBalanceWallet}
              label="Wallet"
              value={`₹${(userProfile.walletBalance || 0).toLocaleString('en-IN')}`}
              onClick={() => navigate('/user/wallet')}
            />
            <MenuItem icon={FiCreditCard} label="Payment Methods" onClick={() => navigate('/user/manage-payment-methods')} />
            <MenuItem icon={FiBell} label="Notifications" onClick={() => navigate('/user/notifications')} />
            <MenuItem icon={FiHeadphones} label="Help & Support" onClick={() => navigate('/user/help-support')} />
          </motion.div>

          <motion.div variants={itemVariants} className={menuGroupClass}>
            <MenuItem icon={FiInfo} label="About Us" onClick={() => navigate('/user/about-us')} />
            <MenuItem icon={FiFileText} label="Terms & Services" onClick={() => navigate('/user/terms-services')} />
            <MenuItem icon={FiShield} label="Privacy Policy" onClick={() => navigate('/user/privacy-policy')} />
          </motion.div>

          <motion.div variants={itemVariants} className={menuGroupClass}>
            <MenuItem icon={FiLogOut} label="Logout" onClick={() => setConfirmLogout(true)} color="text-red-500" />
          </motion.div>
        </motion.main>
      </div>

      <ConfirmDialog
        isOpen={confirmLogout}
        onClose={() => setConfirmLogout(false)}
        onConfirm={handleLogout}
        title="Log out?"
        message="You will need to sign in again to book or track a service."
        confirmLabel="Log out"
        type="danger"
      />
    </div>
  );
};

export default Account;
