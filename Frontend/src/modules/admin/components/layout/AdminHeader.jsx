import { useState, useEffect } from 'react';
import { FiMenu, FiBell, FiLogOut } from 'react-icons/fi';
import { useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import Button from '../Button';
import NotificationWindow from './NotificationWindow';
import { adminAuthService } from '../../../../services/authService';

const AdminHeader = ({ onMenuClick }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [showNotifications, setShowNotifications] = useState(false);

  const handleLogout = async () => {
    try {
      await adminAuthService.logout();
      toast.success('Logged out successfully');
      navigate('/admin/login');
    } catch (error) {
      console.error('Logout error:', error);
      // Even if API call fails, clear local storage and redirect
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('adminData');
      toast.success('Logged out successfully');
      navigate('/admin/login');
    }
  };

  const toggleNotifications = () => {
    setShowNotifications(!showNotifications);
  };

  // Get page info from pathname
  const getPageInfo = (pathname) => {
    const mappings = [
      { path: '/admin/wallets', title: 'Wallets', description: 'Add incentives, deduct penalties and record payouts' },
      { path: '/admin/control-center/jobs', title: "All Jobs", description: "B2C bookings and B2B jobs in one place" },
      { path: '/admin/control-center/disputes', title: "Disputes", description: "Complaints raised by customers and B2B companies" },
      { path: '/admin/control-center/refunds', title: "Refunds", description: "Customer refunds (Razorpay / wallet) and B2B wallet refunds. Issue B2C refunds from a booking's payment panel or by resolving a dispute." },
      { path: '/admin/control-center/reports', title: "Finance & B2B Reports", description: "Refunds, withdrawals, commission and all-company B2B figures" },
      { path: '/admin/control-center/vendor-offerings', title: "Vendor Service Offerings", description: "Vendors submit offerings; approve before they can activate them." },
      { path: '/admin/settings/locations', title: "Locations & Coverage", description: "Countries, states, pincodes and service areas, plus who can serve a pincode." },
      { path: '/admin/control-center/notification-templates', title: "Notification Templates", description: "Turn events on/off, choose channels (push, SMS, email…) and edit the text. Delivery logs are under Notifications." },
      { path: '/admin/control-center/audit-logs', title: "Audit Logs", description: "Every admin change is recorded with actor, target, old and new values, and the reason given." },
      { path: '/admin/control-center/roles', title: "Roles & Permissions", description: "The API enforces these — hiding a menu item is not the only control." },
      { path: '/admin/dashboard', title: 'Dashboard', description: "Welcome back! Here's your business overview." },
      { path: '/admin/users/all', title: 'All Users', description: 'Manage platform customers and their activity' },
      { path: '/admin/users/bookings', title: 'User Bookings', description: 'Track customer booking history' },
      { path: '/admin/users/analytics', title: 'User Analytics', description: 'Analyze customer behavior and growth' },
      { path: '/admin/users/transactions', title: 'User Transactions', description: 'Monitor customer financial transactions' },
      { path: '/admin/users', title: 'Users', description: 'Manage platform customers and their activity' },
      { path: '/admin/vendors/all', title: 'All Vendors', description: 'Manage platform vendors and their activity' },
      { path: '/admin/vendors/analytics', title: 'Vendor Analytics', description: 'Analyze vendor performance' },
      { path: '/admin/vendors/form-builder', title: 'Service Form Builder', description: 'Profile fields and registration form steps' },
      { path: '/admin/vendors/project-templates', title: 'Project OS Templates', description: 'Reusable project stages for business jobs' },
      { path: '/admin/vendors/assignment-engine', title: 'Project Assignment Engine', description: 'Vendor queue timeouts, freelancer pool and scoring weights' },
      { path: '/admin/vendors/gst-verifications', title: 'GST Verifications', description: 'Review vendor GST details' },
      { path: '/admin/vendors/cin-verifications', title: 'CIN Verifications', description: 'Review vendor company registration details' },
      { path: '/admin/vendors/cgpe-suite', title: 'CGPE Suite', description: 'UPI and location checks' },
      { path: '/admin/vendors/support', title: 'Vendor Support', description: 'Vendor support tickets' },
      { path: '/admin/vendors/settings-module', title: 'Vendor Settings', description: 'Vendor module configuration' },
      { path: '/admin/vendors/bookings', title: 'Vendor Bookings', description: 'Bookings handled by vendors' },
      { path: '/admin/vendors/service-management', title: 'Service Management', description: 'Manage vendor services' },
      { path: '/admin/vendors/services-catalog', title: 'Vendor Services Catalog', description: 'Services vendors can offer' },
      { path: '/admin/vendors/parts-catalog', title: 'Vendor Parts Catalog', description: 'Parts and prices available to vendors' },
      { path: '/admin/vendors', title: 'Vendors', description: 'Manage vendor registrations and performance' },
      { path: '/admin/workers/all', title: 'All Workers', description: 'Manage platform workers and their activity' },
      { path: '/admin/workers/analytics', title: 'Worker Analytics', description: 'Analyze worker performance' },
      { path: '/admin/workers', title: 'Workers', description: 'Monitor and manage platform workers' },
      { path: '/admin/bookings', title: 'Bookings', description: 'Track and manage service bookings' },
      { path: '/admin/bookings/notifications', title: 'Order Notifications', description: 'Track booking alerts and updates' },
      { path: '/admin/user-categories', title: 'User Catalog', description: 'Manage platform services and categories' },
      { path: '/admin/payments/users', title: 'User Transactions', description: 'Monitor customer financial transactions' },
      { path: '/admin/b2b/companies', title: 'B2B Company Approvals', description: 'Review and approve corporate onboarding' },
      { path: '/admin/b2b/unassigned', title: 'Unassigned Jobs', description: 'Jobs that automatic routing could not place' },
      { path: '/admin/b2b/contracts', title: 'B2B Contracts', description: 'Rate agreements and SLA terms per company' },
      { path: '/admin/b2b/pricing', title: 'B2B Pricing', description: 'Rules that price company jobs' },
      { path: '/admin/b2b/wallets', title: 'Corporate Wallets', description: 'Balances and top-ups for partner companies' },
      { path: '/admin/b2b/transactions', title: 'B2B Transactions', description: 'Wallet ledger across companies' },
      { path: '/admin/b2b/invoices', title: 'B2B Invoices', description: 'Invoices raised to companies' },
      { path: '/admin/b2b/reports', title: 'B2B Reports', description: 'Volume, spend and SLA performance' },
      { path: '/admin/b2b/support', title: 'B2B Support', description: 'Tickets raised by companies' },
      { path: '/admin/b2b/settings', title: 'B2B Settings', description: 'Routing, SLA, payments and bulk upload rules' },
      { path: '/admin/b2b', title: 'B2B', description: 'Corporate partners, wallets, invoices and support' },
      { path: '/admin/vendors/payments', title: 'Vendor Payments', description: 'Monitor vendor earnings and payouts' },
      { path: '/admin/vendors/settlements/pending', title: 'Pending Settlements', description: 'Review and approve vendor cash settlements' },
      { path: '/admin/vendors/settlements/withdrawals', title: 'Withdrawal Requests', description: 'Manage vendor payout requests' },
      { path: '/admin/vendors/settlements/vendors', title: 'Vendor Balances', description: 'Monitor vendor dues and credit limits' },
      { path: '/admin/vendors/settlements/history', title: 'Settlement History', description: 'View past transaction records' },
      { path: '/admin/vendors/settlements', title: 'Settlements', description: 'Manage financial settlements' },
      { path: '/admin/workers/payments', title: 'Worker Payments', description: 'Monitor worker earnings and payouts' },
      { path: '/admin/workers/verifications', title: 'Worker Verification', description: 'Review worker KYC and documents' },
      { path: '/admin/engineers/all', title: 'All Engineers', description: 'Approve, suspend and manage engineer profiles' },
      { path: '/admin/engineers/jobs', title: 'Engineer Jobs', description: 'Vendor ops and B2B jobs across all engineers' },
      { path: '/admin/engineers/payments', title: 'Engineer Payments', description: 'Monitor engineer wallet and payouts' },
      { path: '/admin/engineers/verifications', title: 'Engineer Verification', description: 'Review engineer KYC and documents' },
      { path: '/admin/banners', title: 'Banners & Offers', description: 'Images on the customer app home page' },
      { path: '/admin/engineers/coupons', title: 'Coupons & Offers', description: 'Discounts and banners for engineer joining' },
      { path: '/admin/engineers/analytics', title: 'Engineer Analytics', description: 'Analyze engineer performance' },
      { path: '/admin/engineers', title: 'Engineers', description: 'Manage engineers, jobs, payments and verification' },
      { path: '/admin/payments/revenue', title: 'Admin Revenue', description: 'Track platform commissions and income' },
      { path: '/admin/payments/reports', title: 'Payment Report', description: 'Analyze payment data and financial insights' },
      { path: '/admin/payments', title: 'Payments & Settlements', description: 'Monitor transactions and revenue' },
      { path: '/admin/reports', title: 'Reports', description: 'Analyze platform performance with data insights' },
      { path: '/admin/notifications', title: 'Notifications', description: 'Stay updated with platform activities' },
      { path: '/admin/settings', title: 'Settings', description: 'Configure platform preferences' },
      { path: '/admin/plans', title: 'Subscription Plans', description: 'Manage service subscription plans' },
      { path: '/admin/services', title: 'Services', description: 'Manage platform service categories' },
      { path: '/admin/services', title: 'Services', description: 'Manage platform service categories' },
      { path: '/admin/settlements/pending', title: 'Pending Settlements', description: 'Review and approve vendor cash settlements' },
      { path: '/admin/settlements/withdrawals', title: 'Withdrawal Requests', description: 'Manage vendor payout requests' },
      { path: '/admin/settlements/vendors', title: 'Vendor Balances', description: 'Monitor vendor dues and credit limits' },
      { path: '/admin/settlements/history', title: 'Settlement History', description: 'View past transaction records' },
      { path: '/admin/settlements', title: 'Settlements', description: 'Manage financial settlements' },
      { path: '/admin/reviews', title: 'Reviews', description: 'Manage platform reviews and ratings' },
      { path: '/admin/scrap', title: 'Scrap Orders', description: 'Manage platform scrap collection orders' },
    ];

    const match = mappings
      .filter(m => pathname === m.path || pathname.startsWith(m.path + '/'))
      .sort((a, b) => b.path.length - a.path.length)[0];

    if (match) return match;

    const path = pathname.split('/').pop() || 'dashboard';
    return {
      title: path.charAt(0).toUpperCase() + path.slice(1),
      description: `Manage your ${path} here.`
    };
  };

  const { title, description } = getPageInfo(location.pathname);

  // Notification Logic
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchNotifications = async () => {
    try {
      // Import api dynamically if needed or just use fetch with auth headers
      // Since we don't have api imported, let's use adminAuthService's axios instance if available, or just fetch
      // Assuming api.js handles interceptors. Let's import api at top.
      const { default: api } = await import('../../../../services/api');
      const res = await api.get('/notifications/admin');
      if (res.data.success) {
        setNotifications(res.data.data);
        setUnreadCount(res.data.unreadCount);
      }
    } catch (error) {
      console.error('Failed to fetch notifications:', error);
    }
  };

  useEffect(() => {
    fetchNotifications();
    // Optional: Poll every 60 seconds
    const interval = setInterval(fetchNotifications, 60000);
    return () => clearInterval(interval);
  }, []);

  const handleMarkAsRead = async (id) => {
    try {
      const { default: api } = await import('../../../../services/api');
      await api.put(`/notifications/${id}/read`);
      // Optimistic update
      setNotifications(prev => prev.map(n => n._id === id ? { ...n, isRead: true } : n));
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (error) {
      console.error('Error marking as read:', error);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      const { default: api } = await import('../../../../services/api');
      await api.put(`/notifications/read-all`);
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (error) {
      console.error('Error marking all as read:', error);
    }
  };

  const handleDelete = async (id) => {
    try {
      const { default: api } = await import('../../../../services/api');
      await api.delete(`/notifications/${id}`);
      setNotifications(prev => prev.filter(n => n._id !== id));
      // If deleted was unread, decrease count? We don't know easily without checking.
      // Ideally re-fetch or check current state
      fetchNotifications();
    } catch (error) {
      console.error('Error deleting notification:', error);
    }
  };

  return (
    <header
      className="bg-white fixed top-0 left-0 right-0 z-30 transition-all duration-300 lg:left-[278px] border-b border-gray-100 shadow-sm"
      style={{
        paddingTop: 'env(safe-area-inset-top, 0px)',
      }}
    >
      <div className="flex items-center justify-between px-4 lg:px-6 py-6">
        {/* Left: Menu Button & Page Title */}
        <div className="flex items-center gap-4">
          <Button
            onClick={onMenuClick}
            variant="icon"
            className="lg:hidden text-gray-700"
            icon={FiMenu}
          />
          <div>
            <h1 className="text-2xl font-bold text-gray-800 mb-1">{title}</h1>
            <p className="text-[10px] sm:text-xs text-gray-500 font-medium">{description}</p>
          </div>
        </div>

        {/* Right: Notifications & Logout */}
        <div className="flex items-center gap-4">
          {/* Notifications */}
          <div className="relative">
            <Button
              data-notification-button
              onClick={toggleNotifications}
              variant="icon"
              className="text-gray-700"
              icon={FiBell}
            />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 w-4 h-4 bg-red-500 rounded-full text-[10px] text-white flex items-center justify-center font-bold">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}

            <NotificationWindow
              isOpen={showNotifications}
              onClose={() => setShowNotifications(false)}
              position="right"
              notifications={notifications}
              onMarkAsRead={handleMarkAsRead}
              onMarkAllAsRead={handleMarkAllAsRead}
              onDelete={handleDelete}
            />
          </div>

          {/* Logout Button */}
          <Button
            onClick={handleLogout}
            variant="ghost"
            icon={FiLogOut}
            size="sm"
            className="text-gray-700 hover:bg-red-600 hover:text-white hover:border-red-600 border border-gray-300"
          >
            Logout
          </Button>
        </div>
      </div>
    </header>
  );
};

export default AdminHeader;

