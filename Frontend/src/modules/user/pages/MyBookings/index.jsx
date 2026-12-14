import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiHeadphones, FiClock, FiChevronRight, FiCheckCircle, FiTag, FiShield } from 'react-icons/fi';
// toast removed
import { motion } from 'framer-motion';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntersection } from 'react-use';
import NotificationBell from '../../components/common/NotificationBell';
import { bookingService } from '../../../../services/bookingService';
import api from '../../../../services/api';
import { useSocket } from '../../../../context/SocketContext';
import BookingCard from './components/BookingCard';
import ServiceRequestCard from './components/ServiceRequestCard';

// Project (form-based) service requests, mapped onto the booking tabs
const REQUEST_TAB_STATUSES = {
  upcoming: ['Pending', 'Assigned', 'In Progress'],
  completed: ['Completed'],
  cancelled: ['Cancelled']
};

// Need Help Component
const SupportCard = ({ onContact }) => (
  <div className="px-4 mt-2">
    <button
      type="button"
      onClick={onContact}
      className="w-full p-4 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-3 text-left active:bg-gray-50"
    >
      <FiHeadphones className="w-5 h-5 shrink-0 text-[#10AFA5]" />
      <span className="flex-1 text-card font-semibold text-[#0F172A]">Need help? Contact support</span>
      <FiChevronRight className="w-4 h-4 text-gray-300" />
    </button>
  </div>
);

// Trust Badges Component
const TrustBadges = () => (
  <div className="px-4 py-5 grid grid-cols-4 gap-2">
    {[
      { title: 'Verified experts', Icon: FiCheckCircle },
      { title: 'Upfront pricing', Icon: FiTag },
      { title: 'Service warranty', Icon: FiShield },
      { title: 'On-time service', Icon: FiClock },
    ].map(({ title, Icon }) => (
      <div key={title} className="flex flex-col items-center text-center gap-1.5">
        <Icon className="w-5 h-5 text-[#10AFA5]" />
        <p className="text-caption font-medium text-slate-500 leading-tight">{title}</p>
      </div>
    ))}
  </div>
);

const MyBookings = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const socketObj = useSocket();
  const socket = socketObj?.socket || socketObj;
  const [filter, setFilter] = useState('all');
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    status: queryStatus,
  } = useInfiniteQuery({
    queryKey: ['myBookings', filter],
    queryFn: async ({ pageParam = 1 }) => {
      const params = { page: pageParam, limit: 10 };
      if (filter !== 'all') {
        if (filter === 'upcoming') {
          params.status = 'searching,confirmed,in_progress,in-progress,journey_started,visited';
        } else {
          params.status = filter;
        }
      }
      return await bookingService.getUserBookings(params);
    },
    getNextPageParam: (lastPage) => {
      // Handle missing pagination data robustly
      if (!lastPage || !lastPage.pagination) return undefined;
      const { page, pages } = lastPage.pagination;
      return page < pages ? page + 1 : undefined;
    },
    staleTime: 1000 * 60 * 5, // 5 minutes cache
  });

  const { data: serviceRequests = [] } = useQuery({
    queryKey: ['myServiceRequests'],
    queryFn: async () => {
      const res = await api.get('/public/service-requests');
      return res.data?.data || [];
    },
    staleTime: 1000 * 60,
  });
  const visibleRequests = filter === 'all'
    ? serviceRequests
    : serviceRequests.filter((r) => REQUEST_TAB_STATUSES[filter]?.includes(r.status));

  // Extract bookings from infinite query data structure
  const bookings = useMemo(() => {
    return data?.pages.flatMap((page) => page.data || []) || [];
  }, [data]);

  // Socket.IO Real-time Updates
  useEffect(() => {
    if (!socket) return;

    const handleBookingUpdate = () => {
      // Invalidate the query cache to trigger a refetch of the currently visible bookings
      queryClient.invalidateQueries({ queryKey: ['myBookings'] });
      // We could also do an optimistic update, but invalidation is safer for pagination consistency
    };

    socket.on('bookingUpdated', handleBookingUpdate);
    socket.on('workerAssigned', handleBookingUpdate);
    socket.on('workerStarted', handleBookingUpdate);
    socket.on('workerArrived', handleBookingUpdate);
    socket.on('serviceCompleted', handleBookingUpdate);
    socket.on('paymentCompleted', handleBookingUpdate);

    return () => {
      socket.off('bookingUpdated', handleBookingUpdate);
      socket.off('workerAssigned', handleBookingUpdate);
      socket.off('workerStarted', handleBookingUpdate);
      socket.off('workerArrived', handleBookingUpdate);
      socket.off('serviceCompleted', handleBookingUpdate);
      socket.off('paymentCompleted', handleBookingUpdate);
    };
  }, [socket, queryClient]);

  // Infinite Scroll Intersection Observer
  const loadMoreRef = useRef(null);
  const intersection = useIntersection(loadMoreRef, {
    root: null,
    rootMargin: '100px',
    threshold: 0.1,
  });

  useEffect(() => {
    if (intersection && intersection.isIntersecting && hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [intersection, hasNextPage, isFetchingNextPage, fetchNextPage]);

  // Calculate dynamic counts (if backend supports it, otherwise approximate from currently loaded)
  // Since we rely on infinite scroll, we show static labels without dynamic totals unless the API returns overall totals
  const tabs = [
    { id: 'all', label: 'All' },
    { id: 'upcoming', label: 'Upcoming' },
    { id: 'completed', label: 'Completed' },
    { id: 'cancelled', label: 'Cancelled' },
  ];

  return (
    <div className="min-h-screen pb-[env(safe-area-inset-bottom)] bg-[#F8FAFC] relative">
      <div className="relative z-10">
        
        {/* Header */}
        <header className="pt-3 pb-1 px-4 flex items-center justify-between bg-white">
          <h1 className="text-title leading-snug font-bold text-[#0F172A]">My Bookings</h1>
          <NotificationBell />
        </header>

        {/* Filter Tabs (Urban Company style pill shape) */}
        <div className="bg-white sticky top-0 z-20 px-4 py-2 shadow-[0_4px_12px_rgba(0,0,0,0.02)]">
          <div className="flex w-full gap-1 bg-slate-100 p-1 rounded-2xl">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id)}
                className={`flex-1 min-w-0 h-9 rounded-xl text-body font-bold whitespace-nowrap transition-colors ${
                  filter === tab.id
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'bg-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Bookings List Area */}
        <main className="px-4 pt-4 pb-2 w-full">
          {visibleRequests.length > 0 && (
            <section className="mb-5">
              <h2 className="text-body font-bold text-slate-500 uppercase tracking-wide mb-2.5">Project Requests</h2>
              <div className="space-y-3.5">
                {visibleRequests.map((request) => (
                  <ServiceRequestCard
                    key={request.requestCode}
                    request={request}
                    onClick={() => navigate(`/user/service-request/track/${request.requestCode}`)}
                  />
                ))}
              </div>
              {bookings.length > 0 && (
                <h2 className="text-body font-bold text-slate-500 uppercase tracking-wide mt-5">Service Bookings</h2>
              )}
            </section>
          )}
          {queryStatus === 'pending' ? (
            // Skeleton Loader
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-white rounded-[20px] p-4 border border-slate-100 flex gap-4">
                  <div className="w-[88px] h-[88px] shrink-0 bg-slate-100 rounded-xl animate-pulse"></div>
                  <div className="flex-1 py-1 flex flex-col justify-between">
                    <div>
                      <div className="h-3 bg-slate-100 rounded w-full mb-2 animate-pulse"></div>
                      <div className="h-4 bg-slate-100 rounded w-2/3 mb-2 animate-pulse"></div>
                      <div className="h-3 bg-slate-100 rounded w-1/2 animate-pulse"></div>
                    </div>
                    <div className="flex justify-between items-center pt-2">
                      <div className="h-5 bg-slate-100 rounded-full w-16 animate-pulse"></div>
                      <div className="h-7 bg-slate-100 rounded-lg w-24 animate-pulse"></div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : queryStatus === 'error' ? (
            <div className="text-center py-10 text-red-500 font-medium">
              Failed to load bookings. Please try again.
            </div>
          ) : bookings.length === 0 ? (
            visibleRequests.length > 0 ? null : (
            // Empty State
            <div className="flex flex-col items-center text-center px-6 pt-14 pb-8">
              <div className="w-16 h-16 rounded-full bg-[#10AFA5]/10 flex items-center justify-center mb-3">
                <FiClock className="w-7 h-7 text-[#10AFA5]" />
              </div>
              <h3 className="text-title font-bold text-[#0F172A]">No bookings yet</h3>
              <p className="text-body text-slate-500 mt-1 max-w-xs">{filter === 'all'
                ? "You haven't booked any services yet."
                : `You don't have any ${filter} bookings at the moment.`}</p>
              <button
                type="button"
                onClick={() => navigate('/user/services')}
                className="mt-4 h-11 px-6 rounded-2xl bg-[#10AFA5] text-white text-body font-bold shadow-md shadow-[#10AFA5]/15 active:scale-[0.98] transition-transform"
              >
                Browse services
              </button>
            </div>
            )
          ) : (
            // Render Bookings
            <div className="space-y-3.5">
              {bookings.map((booking, idx) => (
                <motion.div
                  key={booking._id || booking.id || idx}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05 }}
                >
                  <BookingCard 
                    booking={booking} 
                    onClick={() => navigate(`/user/booking/${booking._id || booking.id}`)}
                  />
                </motion.div>
              ))}
              
              {/* Infinite Scroll Trigger */}
              <div ref={loadMoreRef} className="py-4 flex justify-center">
                {isFetchingNextPage ? (
                  <div className="w-6 h-6 border-2 border-[#10AFA5] border-t-transparent rounded-full animate-spin"></div>
                ) : hasNextPage ? (
                  <span className="text-transparent">Load More</span>
                ) : (
                  <span className="text-body font-medium text-slate-400">No more bookings</span>
                )}
              </div>
            </div>
          )}
        </main>

        <SupportCard onContact={() => navigate('/user/help-support')} />
        <TrustBadges />

      </div>
    </div>
  );
};

export default MyBookings;
