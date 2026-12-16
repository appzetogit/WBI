import React, { createContext, useContext, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { motion, useMotionValue, useTransform } from 'framer-motion';
import { toast } from 'react-hot-toast';
import { playNotificationSound, isSoundEnabled, playAlertRing } from '../utils/notificationSound';
import { bannerLink } from '../utils/bannerLink';

const SwipeableNotification = ({ t, data, onClick }) => {
  const x = useMotionValue(0);
  const opacity = useTransform(x, [-200, 0, 200], [0, 1, 0]);

  return (
    <motion.div
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      style={{ x, opacity }}
      onDragEnd={(e, { offset, velocity }) => {
        const swipe = Math.abs(offset.x) * velocity.x;
        if (Math.abs(offset.x) > 80) { // Threshold
          toast.dismiss(t.id);
        }
      }}
      initial={{ opacity: 0, y: -20, scale: 0.9 }}
      animate={{
        opacity: t.visible ? 1 : 0,
        y: t.visible ? 0 : -20,
        scale: t.visible ? 1 : 0.95
      }}
      transition={{ type: "spring", stiffness: 400, damping: 25 }}
      whileTap={{ scale: 0.98 }}
      className="max-w-md w-full bg-white/95 backdrop-blur-sm shadow-2xl rounded-2xl pointer-events-auto flex ring-1 ring-gray-900/5 cursor-pointer dark:bg-gray-800 dark:ring-gray-700"
      onClick={onClick}
    >
      <div className="flex-1 w-0 p-4">
        <div className="flex items-start">
          <div className="flex-shrink-0 pt-0.5">
            <div className="h-10 w-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-md">
              <span className="text-lg">🔔</span>
            </div>
          </div>
          <div className="ml-3 flex-1">
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              {data.title}
            </p>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400 line-clamp-2">
              {data.message}
            </p>
          </div>
        </div>
      </div>
      <div className="flex border-l border-gray-200 dark:border-gray-700">
        <button
          onClick={(e) => {
            e.stopPropagation();
            toast.dismiss(t.id);
          }}
          className="w-full border border-transparent rounded-none rounded-r-2xl p-4 flex items-center justify-center text-sm font-medium text-gray-400 hover:text-gray-500 focus:outline-none"
        >
          ✕
        </button>
      </div>
    </motion.div>
  );
};

const SocketContext = createContext(null);

const isLocalHost =
  typeof window !== 'undefined' &&
  (/^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname) ||
    /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(window.location.hostname));

const SOCKET_URL = isLocalHost
  ? window.location.origin
  : (import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_BASE_URL?.replace(/\/api$/, '') || 'https://app.wbinfs.com');

export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();

  const activeTokenRef = React.useRef(null);
  const activeUserTypeRef = React.useRef(null);
  const activeSocketRef = React.useRef(null);

  // Determine user type based on path
  const getUserType = (path) => {
    if (path.includes('/login') || path.includes('/signup')) return null;
    if (path.startsWith('/vendor')) return 'vendor';
    if (path.startsWith('/worker')) return 'worker';
    if (path.startsWith('/engineer')) return 'engineer';
    if (path.startsWith('/admin')) return 'admin';
    if (path.startsWith('/user')) return 'user';
    if (path.startsWith('/b2b')) return 'b2b';
    return null;
  };

  const userType = getUserType(location.pathname);

  useEffect(() => {
    if (!userType) {
      if (activeSocketRef.current) {
        activeSocketRef.current.disconnect();
        activeSocketRef.current = null;
      }
      setSocket(null);
      activeTokenRef.current = null;
      activeUserTypeRef.current = null;
      return;
    }

    let tokenKey = 'accessToken';
    switch (userType) {
      case 'vendor':
        tokenKey = 'vendorAccessToken';
        break;
      case 'worker':
        tokenKey = 'workerAccessToken';
        break;
      case 'engineer':
        tokenKey = 'engineerAccessToken';
        break;
      case 'admin':
        tokenKey = 'adminAccessToken';
        break;
      case 'b2b':
        tokenKey = 'b2bAccessToken';
        break;
      case 'user':
      default:
        tokenKey = 'accessToken';
        break;
    }

    const token =
      sessionStorage.getItem(tokenKey) ||
      localStorage.getItem(tokenKey) ||
      sessionStorage.getItem('workerAccessToken') ||
      localStorage.getItem('workerAccessToken') ||
      sessionStorage.getItem('accessToken') ||
      localStorage.getItem('accessToken') ||
      sessionStorage.getItem('token') ||
      localStorage.getItem('token');

    // If no token, we don't connect
    if (!token) {
      if (activeSocketRef.current) {
        activeSocketRef.current.disconnect();
        activeSocketRef.current = null;
      }
      setSocket(null);
      activeTokenRef.current = null;
      activeUserTypeRef.current = null;
      return;
    }

    // Reuse existing socket if connection, token, and userType are already active and matching
    if (activeSocketRef.current && activeSocketRef.current.connected && activeTokenRef.current === token && activeUserTypeRef.current === userType) {
      return;
    }

    // Disconnect previous if any
    if (activeSocketRef.current) {
      activeSocketRef.current.disconnect();
      activeSocketRef.current = null;
    }

    activeTokenRef.current = token;
    activeUserTypeRef.current = userType;

    const newSocket = io(SOCKET_URL, {
      auth: {
        token: token
      },
      transports: ['polling', 'websocket'],
      withCredentials: true,
      secure: SOCKET_URL.startsWith('https'),
      // Never disable TLS verification in production
      ...(import.meta.env.DEV ? { rejectUnauthorized: false } : {}),
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
      autoConnect: true
    });

    activeSocketRef.current = newSocket;
    setSocket(newSocket);

    newSocket.on('connect', () => {
      // console.log(`✅ ${userType.toUpperCase()} App Socket connected`);

      // Register FCM token for push notifications (on page load/refresh)
      if (userType && token) {
        // console.log(`[SocketContext] Registering FCM token for ${userType}...`);
        import('../services/pushNotificationService').then((module) => {
          module.registerFCMToken(userType, true).then((fcmToken) => {
            if (fcmToken) {
              // console.log(`[SocketContext] ✅ FCM token registered for ${userType}`);
            } else {
              // console.log(`[SocketContext] ⚠️ FCM token registration returned null for ${userType}`);
            }
          }).catch((err) => {
            // console.error(`[SocketContext] ❌ FCM token registration failed for ${userType}:`, err);
          });
        }).catch((err) => {
          console.warn('Failed to load pushNotificationService dynamically:', err);
        });
      }

      // If vendor, join vendor-specific room just in case backend expects it
      if (userType === 'vendor') {
        const vendorData = JSON.parse(localStorage.getItem('vendorData') || '{}');
        const vendorId = vendorData.id || vendorData._id;
        if (vendorId) {
          newSocket.emit('join_vendor_room', vendorId);
        }
      }

      // If worker, register worker session on backend
      if (userType === 'worker') {
        const workerData = JSON.parse(localStorage.getItem('workerData') || '{}');
        const workerId = workerData.id || workerData._id;
        const userId = workerData.userId || workerId;
        if (workerId) {
          newSocket.emit('worker:register', {
            workerId,
            userId,
            role: 'worker',
            device: 'web'
          });
        }
      }
    });

    newSocket.on('disconnect', () => {
      // console.log(`❌ ${userType.toUpperCase()} App Socket disconnected`);
    });

    newSocket.on('connect_error', (err) => {
      // Silently handle typical connection errors to avoid spam, or log only critical ones
      if (err.message && err.message.includes('Authentication error')) {
        console.warn(`[SocketContext] Auth error (${userType}). Stopping reconnection attempts.`);
        newSocket.disconnect();
      }
    });

    // Listen for generic notifications
    newSocket.on('notification', (data) => {
      // console.log('🔔 App Notification received:', data);

      if (isSoundEnabled(userType)) {
        playNotificationSound();
      }

      // Show custom toast for all notifications
      toast.custom((t) => (
        <SwipeableNotification
          t={t}
          data={data}
          onClick={() => {
            toast.dismiss(t.id);
            if (userType === 'vendor') {
              const actionUrl = data.actionUrl || data.data?.actionUrl || data.data?.link;
              if (actionUrl) {
                if (actionUrl.startsWith('http') || actionUrl.startsWith('/')) {
                  navigate(actionUrl.startsWith('http') ? actionUrl : actionUrl);
                } else {
                  const path = location.pathname.split('/').slice(0, 3).join('/') || '/vendor';
                  navigate(`${path}/${actionUrl.replace(/^\//, '')}`);
                }
                return;
              }
              if (data.module === 'finance' || data.relatedType === 'withdrawal' || data.relatedType === 'invoice') {
                const path = location.pathname.split('/').slice(0, 3).join('/') || '/vendor';
                navigate(`${path}/finance/wallet`);
                return;
              }
              if (data.relatedId && (data.relatedType === 'booking' || data.type?.includes('booking'))) {
                navigate(`/vendor/booking/${data.relatedId}`);
                return;
              }
              const path = location.pathname.split('/').slice(0, 3).join('/') || '/vendor';
              navigate(`${path}/notifications`);
              return;
            }
            // A customer notification that carries its own link opens it
            const link = userType === 'user' && bannerLink({ redirectValue: data.actionUrl || data.data?.actionUrl || data.data?.link });
            if (link) {
              if (link.external) window.open(link.external, '_blank', 'noopener');
              else navigate(link.path);
              return;
            }
            if (data.relatedId) {
              if (userType === 'worker') navigate(`/worker/job/${data.relatedId}`);
              else if (userType === 'engineer') {
                const d = data.data || {};
                if (d.isOpsJob === '1' || d.isOpsJob === true || data.relatedType === 'vendor_ops_job') {
                  navigate(`/engineer/ops-jobs/${data.relatedId}`);
                } else if (data.notifyCategory === 'payments' || data.relatedType === 'transaction' || data.relatedType === 'withdrawal') {
                  navigate('/engineer/wallet');
                } else {
                  navigate(`/engineer/job/${data.relatedId}`);
                }
              } else navigate(`/user/booking/${data.relatedId}`);
            }
          }}
        />
      ), {
        id: 'socket-notification', // Prevent stacking
        duration: 3500, // Slightly longer to allow interaction/reading since it's dismissible
        position: 'top-right'
      });

      // Dispatch update events to refresh UI components
      if (userType === 'worker') window.dispatchEvent(new Event('workerJobsUpdated'));
      if (userType === 'engineer') {
        window.dispatchEvent(new Event('engineerJobsUpdated'));
        window.dispatchEvent(new Event('workerNotificationsUpdated'));
      }
      if (userType === 'vendor') {
        window.dispatchEvent(new Event('vendorJobsUpdated'));
        window.dispatchEvent(new Event('vendorNotificationsUpdated'));
        window.dispatchEvent(new Event('vendorStatsUpdated'));
      }
      if (userType === 'user') {
        window.dispatchEvent(new Event('userBookingsUpdated'));
      }
    });

    // Listen for real-time booking updates
    newSocket.on('booking_updated', (data) => {
      // console.log('Booking Updated:', data);
      if (userType === 'user') window.dispatchEvent(new Event('userBookingsUpdated'));
      if (userType === 'vendor') window.dispatchEvent(new Event('vendorJobsUpdated'));
      if (userType === 'worker') window.dispatchEvent(new Event('workerJobsUpdated'));
    });

    // Listen for special Vendor Booking Requests
    if (userType === 'vendor') {
      const refreshSupport = () => {
        window.dispatchEvent(new Event('support:ticketUpdated'));
        window.dispatchEvent(new Event('support:ticketCreated'));
      };
      newSocket.on('support:ticketCreated', refreshSupport);
      newSocket.on('support:ticketUpdated', refreshSupport);
      newSocket.on('support:ticketCommented', refreshSupport);
      newSocket.on('support:slaBreach', refreshSupport);

      newSocket.on('new_booking_request', (data) => {
        // console.log('🚨 New Booking Request Alert:', data);

        // Play urgent alert ring
        playAlertRing();

        // Save to localStorage for the Alert screen and Dashboard to read
        // Note: Even though we are moving to backend, keeping this for immediate UI responsiveness before potential refresh lag
        const newJob = {
          id: data.bookingId,
          offerId: data.offerId || null,
          serviceType: data.serviceName,
          customerName: data.customerName,
          customerPhone: data.customerPhone,
          location: {
            address: data.address?.addressLine1 || 'Location shared',
            distance: data.distance ? `${data.distance.toFixed(1)} km` : 'Near you'
          },
          price: data.price,
          vendorEarnings: data.vendorEarnings,
          serviceCategory: data.serviceCategory,
          brandName: data.brandName,
          brandIcon: data.brandIcon,
          categoryIcon: data.categoryIcon,
          scheduledDate: data.scheduledDate,
          scheduledTime: data.scheduledTime,
          timeSlot: {
            date: new Date(data.scheduledDate).toLocaleDateString(),
            time: data.scheduledTime
          },
          status: 'requested',
          createdAt: data.createdAt || new Date().toISOString(),
          expiresAt: data.expiresAt,
          timeoutSec: data.timeoutSec || null
        };

        const pendingJobs = JSON.parse(localStorage.getItem('vendorPendingJobs') || '[]');
        if (!pendingJobs.find(job => job.id === newJob.id)) {
          pendingJobs.unshift(newJob);
          localStorage.setItem('vendorPendingJobs', JSON.stringify(pendingJobs));

          // Update stats
          const stats = JSON.parse(localStorage.getItem('vendorStats') || '{}');
          stats.pendingAlerts = (stats.pendingAlerts || 0) + 1;
          localStorage.setItem('vendorStats', JSON.stringify(stats));
        }

        // Notify app components to refresh
        window.dispatchEvent(new Event('vendorJobsUpdated'));
        window.dispatchEvent(new Event('vendorStatsUpdated'));
        window.dispatchEvent(new Event('vendorNotificationsUpdated'));

        // Always show the global alert instead of navigating
        const event = new CustomEvent('showDashboardBookingAlert', { detail: newJob });
        window.dispatchEvent(event);
      });

      // Listen for booking_taken - when another vendor accepts a job
      newSocket.on('booking_taken', (data) => {
        // console.log('⚡ Booking taken by another vendor:', data);
        const takenBookingId = String(data.bookingId);

        // Remove from localStorage
        const pendingJobs = JSON.parse(localStorage.getItem('vendorPendingJobs') || '[]');
        const updatedPending = pendingJobs.filter(job => {
          const jobId = String(job.id || job._id);
          return jobId !== takenBookingId;
        });
        localStorage.setItem('vendorPendingJobs', JSON.stringify(updatedPending));

        // Update stats
        const stats = JSON.parse(localStorage.getItem('vendorStats') || '{}');
        if (stats.pendingAlerts > 0) {
          stats.pendingAlerts = Math.max(0, (stats.pendingAlerts || 0) - 1);
          localStorage.setItem('vendorStats', JSON.stringify(stats));
        }

        // Show toast notification
        toast.error(data.message || 'Job taken by another vendor', { icon: '⚡' });

        // Dispatch specific remove event for instant UI update
        window.dispatchEvent(new CustomEvent('removeVendorBooking', { detail: { id: takenBookingId } }));

        // Notify app components to refresh
        window.dispatchEvent(new Event('vendorJobsUpdated'));
        window.dispatchEvent(new Event('vendorStatsUpdated'));
      });

      // Listen for removeVendorBooking - generic removal (timeout, cancellation, etc.)
      newSocket.on('removeVendorBooking', (data) => {
        const bookingId = String(data.bookingId || data.id);

        // Remove from localStorage
        const pendingJobs = JSON.parse(localStorage.getItem('vendorPendingJobs') || '[]');
        const updatedPending = pendingJobs.filter(job => String(job.id || job._id) !== bookingId);
        localStorage.setItem('vendorPendingJobs', JSON.stringify(updatedPending));

        // Update stats
        const stats = JSON.parse(localStorage.getItem('vendorStats') || '{}');
        if (stats.pendingAlerts > 0) {
          stats.pendingAlerts = Math.max(0, (stats.pendingAlerts || 0) - 1);
          localStorage.setItem('vendorStats', JSON.stringify(stats));
        }

        // Dispatch specific remove event for instant UI update
        window.dispatchEvent(new CustomEvent('removeVendorBooking', { detail: { id: bookingId } }));
        window.dispatchEvent(new Event('vendorJobsUpdated'));
        window.dispatchEvent(new Event('vendorStatsUpdated'));
      });

      newSocket.on('onboarding:status_updated', (data) => {
        window.dispatchEvent(new CustomEvent('vendorOnboardingUpdated', { detail: data }));
        if (data?.provisioningPhase === 'completed' || data?.isActivated) {
          toast.success('Partner workspace provisioned successfully.', { duration: 4000 });
        }
      });

      const handleVendorOpsUpdate = (data, label) => {
        window.dispatchEvent(new Event('vendorOpsUpdated'));
        window.dispatchEvent(new Event('vendorNotificationsUpdated'));
        toast.success(data?.message || label, { duration: 5000 });
      };

      newSocket.on('ops:job_accepted', (data) =>
        handleVendorOpsUpdate(data, `${data?.engineerName || 'Engineer'} accepted the job`)
      );
      newSocket.on('ops:job_rejected', (data) =>
        toast.error(data?.reason || 'Engineer declined the job', { duration: 5000 })
      );
      newSocket.on('ops:job_completed', (data) =>
        handleVendorOpsUpdate(data, 'Field job completed')
      );
      newSocket.on('ops:engineer_assigned', (data) =>
        handleVendorOpsUpdate(data, `Engineer assigned: ${data?.engineerName || ''}`)
      );
      newSocket.on('opportunity:new', () => {
        window.dispatchEvent(new Event('vendorNotificationsUpdated'));
        window.dispatchEvent(new CustomEvent('vendor-opportunity-new'));
      });
      newSocket.on('assignment:vendor_turn', (data) => {
        playAlertRing();
        toast('New project lead — review in Business Intake', {
          duration: 6000,
          onClick: () => navigate('/vendor/business-intake')
        });
        window.dispatchEvent(new Event('vendorNotificationsUpdated'));
      });
    }

    // Listen for special Worker Job Assignments
    if (userType === 'worker') {
      const handleWorkerNewJob = (data) => {
        // Play urgent alert ring
        playAlertRing();

        const newJob = {
          id: data.bookingId,
          _id: data.bookingId,
          offerId: data.offerId || null,
          timeoutSec: data.timeoutSec || 30,
          orderId: data.orderId || data.bookingId,
          serviceType: data.serviceName || 'Service',
          customerName: data.customerName,
          customerPhone: data.customerPhoneMasked || data.customerPhone,
          location: {
            address: data.fullAddress || data.address?.addressLine1 || 'Location shared',
            area: data.addressArea,
            distance: data.distanceKm || data.distance
          },
          price: data.totalAmount || data.price || data.estimatedAmount,
          estimatedPayout: data.estimatedPayout,
          scheduledDate: data.scheduledDate,
          scheduledTime: data.scheduledTime,
          timeSlot: {
            date: new Date(data.scheduledDate || new Date()).toLocaleDateString(),
            time: data.scheduledTime
          },
          paymentMode: data.paymentMode,
          status: 'request_sent',
          createdAt: data.createdAt || new Date().toISOString(),
          acceptExpiresAt: data.acceptExpiresAt
        };

        const pendingJobs = JSON.parse(localStorage.getItem('workerPendingJobs') || '[]');
        if (!pendingJobs.find(job => String(job.id || job._id) === String(newJob.id))) {
          pendingJobs.unshift(newJob);
          localStorage.setItem('workerPendingJobs', JSON.stringify(pendingJobs));
        }

        // Notify app components to refresh
        window.dispatchEvent(new Event('workerJobsUpdated'));

        // Always show the global alert 
        const event = new CustomEvent('showWorkerJobAlert', { detail: newJob });
        window.dispatchEvent(event);
      };

      newSocket.on('new_job_assigned', handleWorkerNewJob);
      newSocket.on('worker:new-booking', handleWorkerNewJob);
      newSocket.on('worker:newBookingRequest', handleWorkerNewJob);

      newSocket.on('worker:bookingExpired', (data) => {
        const expiredBookingId = String(data.bookingId || data.id);
        
        // Remove from localStorage
        const pendingJobs = JSON.parse(localStorage.getItem('workerPendingJobs') || '[]');
        const updatedPending = pendingJobs.filter(job => String(job.id || job._id) !== expiredBookingId);
        localStorage.setItem('workerPendingJobs', JSON.stringify(updatedPending));
        
        // Show toast
        toast.error(data.message || 'This booking has already been accepted by another worker.', { icon: '⚡' });
        
        // Dispatch specific remove event for instant UI update
        window.dispatchEvent(new CustomEvent('removeWorkerJobAlert', { detail: { id: expiredBookingId } }));
        window.dispatchEvent(new Event('workerJobsUpdated'));
      });

      newSocket.on('worker:bookingAlreadyAssigned', (data) => {
        const bookingId = String(data.bookingId || data.id);
        toast.error(data.message || 'This booking has already been accepted by another worker.', { icon: '⚡' });
        window.dispatchEvent(new CustomEvent('removeWorkerJobAlert', { detail: { id: bookingId } }));
        window.dispatchEvent(new Event('workerJobsUpdated'));
      });
    }

    // Vendor Ops jobs assigned to engineer (Business Intake → Project Ops assign)
    if (userType === 'engineer') {
      const handleOpsJobAssigned = (data) => {
        if (isSoundEnabled('engineer')) {
          playAlertRing();
        }

        const newJob = {
          id: data.jobId,
          _id: data.jobId,
          jobId: data.jobId,
          isOpsJob: true,
          serviceName: data.title || 'Vendor Job',
          serviceType: data.title || 'Vendor Job',
          customerName: data.clientName || 'Client',
          location: {
            address: data.address || data.city || 'Location shared',
          },
          price: data.budget,
          status: 'pending_acceptance',
          createdAt: new Date().toISOString(),
        };

        window.dispatchEvent(new Event('ops:job_assigned'));
        window.dispatchEvent(new Event('workerJobsUpdated'));
        window.dispatchEvent(new Event('engineerJobsUpdated'));
        window.dispatchEvent(new Event('workerNotificationsUpdated'));
        window.dispatchEvent(new CustomEvent('showWorkerJobAlert', { detail: newJob }));
      };

      newSocket.on('ops:job_assigned', handleOpsJobAssigned);
      newSocket.on('job:engineer_assigned', handleOpsJobAssigned);

      newSocket.on('engineer:b2bJobOffer', (data) => {
        if (isSoundEnabled('engineer')) playAlertRing();
        window.dispatchEvent(new Event('engineerJobsUpdated'));
        window.dispatchEvent(new Event('workerNotificationsUpdated'));

        // B2B wave offers previously only raised a toast, so the engineer never
        // got the accept/reject popup that ops and B2C jobs get — and the wave
        // timed out. Raise the same full-screen alert, flagged as B2B so
        // GlobalWorkerJobAlert calls the B2B accept endpoint (a B2BJob id 404s
        // on the B2C booking route).
        const b2bAlert = {
          // b2bMatchingService sends { jobId, mongoId, ... }; mongoId is the _id
          // every /engineers/b2b-jobs/:jobId route expects.
          id: data.mongoId || data.jobId,
          _id: data.mongoId || data.jobId,
          jobId: data.jobId,
          isB2BJob: true,
          serviceName: data.service || 'B2B Service',
          serviceType: data.service || 'B2B Service',
          customerName: data.customerName || 'B2B Client',
          location: {
            address: data.address || data.city || 'Location shared'
          },
          status: 'pending_acceptance',
          expiresInSec: data.timeoutSec,
          createdAt: new Date().toISOString()
        };
        window.dispatchEvent(new CustomEvent('showWorkerJobAlert', { detail: b2bAlert }));

        toast(`New B2B offer: ${data.service || data.jobId}`, {
          duration: 5000,
          onClick: () => navigate('/engineer/b2b-jobs')
        });
      });

      newSocket.on('engineer:jobAssigned', (data) => {
        window.dispatchEvent(new Event('engineerJobsUpdated'));
        window.dispatchEvent(new Event('workerNotificationsUpdated'));
        toast.success(`Job assigned: ${data.jobId}`, {
          onClick: () => navigate('/engineer/b2b-jobs')
        });
      });

      newSocket.on('wallet:credited', (data) => {
        if (isSoundEnabled('engineer')) {
          playNotificationSound();
        }
        toast.success(data.message || 'Wallet updated', {
          duration: 5000,
          onClick: () => navigate('/engineer/wallet')
        });
        window.dispatchEvent(new Event('engineerWalletUpdated'));
        window.dispatchEvent(new Event('workerNotificationsUpdated'));
      });

      newSocket.on('freelancer:project_available', (data) => {
        if (isSoundEnabled('engineer')) {
          playAlertRing();
        }
        toast.success(data.title ? `New project: ${data.title}` : 'New freelancer project available', {
          duration: 5000,
          onClick: () => navigate('/engineer/ops-jobs')
        });
        window.dispatchEvent(new Event('engineerJobsUpdated'));
        window.dispatchEvent(new Event('workerNotificationsUpdated'));
      });

      const handleEngineerNewBooking = (data) => {
        if (isSoundEnabled('engineer')) {
          playAlertRing();
        }
        const newJob = {
          id: data.bookingId,
          _id: data.bookingId,
          offerId: data.offerId || null,
          orderId: data.orderId || data.bookingId,
          serviceName: data.serviceName || 'Service Request',
          serviceType: data.serviceName || 'Service Request',
          customerName: data.customerName,
          customerPhone: data.customerPhoneMasked || data.customerPhone,
          location: {
            address: data.fullAddress || data.address || data.addressArea || 'Location shared',
            area: data.addressArea,
            distance: data.distanceKm || data.distance
          },
          price: data.totalAmount || data.price,
          scheduledDate: data.scheduledDate,
          scheduledTime: data.scheduledTime,
          timeSlot: {
            date: new Date(data.scheduledDate || new Date()).toLocaleDateString(),
            time: data.scheduledTime
          },
          timeoutSec: data.timeoutSec || 30,
          acceptExpiresAt: data.acceptExpiresAt,
          status: 'request_sent',
          createdAt: data.createdAt || new Date().toISOString()
        };
        window.dispatchEvent(new Event('engineerJobsUpdated'));
        window.dispatchEvent(new CustomEvent('showWorkerJobAlert', { detail: newJob }));
      };

      newSocket.on('engineer:newBookingRequest', handleEngineerNewBooking);
      newSocket.on('worker:newBookingRequest', handleEngineerNewBooking);

      const handleEngineerOfferClosed = (data) => {
        const bookingId = String(data.bookingId || data.id);
        toast.error(data.message || 'This booking request is no longer available.', { icon: '⚡' });
        window.dispatchEvent(new CustomEvent('removeWorkerJobAlert', { detail: { id: bookingId } }));
        window.dispatchEvent(new Event('engineerJobsUpdated'));
      };

      newSocket.on('engineer:bookingExpired', handleEngineerOfferClosed);
      newSocket.on('engineer:bookingAlreadyAssigned', handleEngineerOfferClosed);
      newSocket.on('worker:bookingExpired', handleEngineerOfferClosed);
      newSocket.on('worker:bookingAlreadyAssigned', handleEngineerOfferClosed);
    }

    return () => {
      // Only disconnect if userType or token changed
    };
  }, [userType]); // Only re-evaluate when userType changes, maintaining continuous socket session across pages

  return (
    <SocketContext.Provider value={socket}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  const socket = useContext(SocketContext);
  if (socket && typeof socket === 'object') {
    socket.socket = socket;
    return socket;
  }
  return null;
};
