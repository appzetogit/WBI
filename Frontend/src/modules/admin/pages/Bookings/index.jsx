import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  FiSearch, FiCalendar, FiDownload, FiMoreVertical,
  FiClock, FiCheckCircle, FiBox, FiTruck, FiXCircle, FiRefreshCw, FiShoppingBag
} from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import { adminBookingService } from '../../../../services/adminBookingService';
import Pagination from '../../components/common/Pagination';
import { getDashboardStats } from '../../../../services/adminDashboardService';
import { useSocket } from '../../../../context/SocketContext';
import { useNavigate, useSearchParams } from 'react-router-dom';
import BookingActions from './BookingActions';
import Select from '../../components/common/Select';

const BookingStatsCard = ({ title, count, icon: Icon, colorClass, bgClass }) => (
  <div className={`p-3 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between ${bgClass}`}>
    <div>
      <div className={`w-8 h-8 rounded-full flex items-center justify-center mb-2 ${colorClass.replace('text-', 'bg-').replace('600', '100')}`}>
        <Icon className={`w-4 h-4 ${colorClass}`} />
      </div>
      <h3 className="text-gray-500 text-[10px] font-bold uppercase tracking-wider">{title}</h3>
      <p className="text-xl font-bold text-gray-800 mt-0.5">{count}</p>
    </div>
    <div className={`w-12 h-12 rounded-full opacity-10 -mr-3 -mb-3 ${colorClass.replace('text-', 'bg-')}`}></div>
  </div>
);

const Bookings = () => {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeDropdown, setActiveDropdown] = useState(null);

  // Filters
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [search, setSearch] = useState(params.get('q') || '');
  const [statusFilter, setStatusFilter] = useState(params.get('status') || 'All Status');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Pagination
  const [page, setPage] = useState(Number(params.get('page')) || 1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Stats
  const [stats, setStats] = useState({
    pending: 0,
    confirmed: 0,
    inProgress: 0,
    completed: 0,
    cancelled: 0,
    total: 0
  });

  // Debounce search
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 500);
    return () => clearTimeout(timer);
  }, [search]);

  // { action, booking } while the cancel popup is open
  const [request, setRequest] = useState(null);

  const openActionModal = (action, booking) => {
    setActiveDropdown(null);
    // Cancel is the only popup; everything else opens on the booking's page
    if (action === 'cancel') return setRequest({ action, booking });
    // Payment, contacts and logs are all on the overview
    const tab = ['assign', 'reassign', 'status', 'track', 'refund', 'note'].includes(action) ? `/${action}` : '';
    navigate(`/admin/bookings/${booking._id}${tab}`);
  };

  const socket = useSocket();

  // Load Data
  const fetchData = async () => {
    try {
      setLoading(true);

      // Fetch Bookings immediately
      const params = {
        page,
        limit,
        search: debouncedSearch,
        startDate,
        endDate
      };
      if (statusFilter !== 'All Status') {
        params.status = statusFilter.toUpperCase().replace(' ', '_');
      }

      const res = await adminBookingService.getAllBookings(params);
      if (res.success) {
        setBookings(res.data);
        setTotalPages(Math.max(1, res.pagination?.pages || 1));
        setTotalItems(res.pagination?.total ?? res.data.length);
      }
    } catch (error) {
      console.error('Error loading bookings:', error);
      toast.error('Failed to load bookings');
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const statsRes = await getDashboardStats();
      if (statsRes.success) {
        const s = statsRes.data.stats;
        setStats({
          pending: s.pendingBookings || 0,
          confirmed: s.confirmedBookings || 0,
          inProgress: s.inProgressBookings || 0,
          completed: s.completedBookings || 0,
          cancelled: s.cancelledBookings || 0,
          total: s.totalBookings || 0
        });
      }
    } catch (error) {
      console.error('Error loading stats:', error);
    }
  };

  // Socket Listener for Dynamic Real-Time Updates
  useEffect(() => {
    if (!socket) return;

    const handleRealTimeUpdate = (data) => {
      // Re-fetch data softly to keep the UI perfectly synced
      fetchData();
      fetchStats();
    };

    socket.on('admin:bookingSearching', handleRealTimeUpdate);
    socket.on('admin:workerRequestSent', handleRealTimeUpdate);
    socket.on('admin:workerAccepted', handleRealTimeUpdate);
    socket.on('admin:assignmentFailed', handleRealTimeUpdate);
    socket.on('admin:urgent_booking_alert', handleRealTimeUpdate);

    return () => {
      socket.off('admin:bookingSearching', handleRealTimeUpdate);
      socket.off('admin:workerRequestSent', handleRealTimeUpdate);
      socket.off('admin:workerAccepted', handleRealTimeUpdate);
      socket.off('admin:assignmentFailed', handleRealTimeUpdate);
      socket.off('admin:urgent_booking_alert', handleRealTimeUpdate);
    };
  }, [socket, page, debouncedSearch, statusFilter, startDate, endDate]);

  useEffect(() => {
    fetchData();
  }, [page, limit, debouncedSearch, statusFilter, startDate, endDate]);

  useEffect(() => {
    fetchStats();
  }, []);

  useEffect(() => {
    const next = {};
    if (debouncedSearch) next.q = debouncedSearch;
    if (statusFilter !== 'All Status') next.status = statusFilter;
    if (page > 1) next.page = String(page);
    setParams(next, { replace: true });
  }, [debouncedSearch, statusFilter, page, setParams]);

  const handleExport = () => {
    const headers = ['Order ID', 'Customer', 'Service', 'Total', 'Status', 'Date'];
    const rows = bookings.map(b => [
      b.bookingNumber,
      b.userId?.name || 'Unknown',
      b.serviceId?.title || 'Service',
      b.finalAmount,
      b.status,
      new Date(b.createdAt).toLocaleDateString()
    ]);

    const csvContent = "data:text/csv;charset=utf-8,"
      + headers.join(",") + "\n"
      + rows.map(e => e.join(",")).join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "bookings.csv");
    document.body.appendChild(link);
    link.click();
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div onClick={() => { setStatusFilter('pending'); setPage(1); }} className="cursor-pointer">
          <BookingStatsCard title="Awaiting" count={stats.pending} icon={FiClock} bgClass="bg-yellow-50" colorClass="text-yellow-600" />
        </div>
        <div onClick={() => { setStatusFilter('confirmed'); setPage(1); }} className="cursor-pointer">
          <BookingStatsCard title="Confirmed" count={stats.confirmed} icon={FiCheckCircle} bgClass="bg-blue-50" colorClass="text-blue-600" />
        </div>
        <div onClick={() => { setStatusFilter('in_progress'); setPage(1); }} className="cursor-pointer">
          <BookingStatsCard title="In Progress" count={stats.inProgress} icon={FiBox} bgClass="bg-purple-50" colorClass="text-purple-600" />
        </div>
        <div onClick={() => { setStatusFilter('completed'); setPage(1); }} className="cursor-pointer">
          <BookingStatsCard title="Completed" count={stats.completed} icon={FiTruck} bgClass="bg-green-50" colorClass="text-green-600" />
        </div>
        <div onClick={() => { setStatusFilter('completed'); setPage(1); }} className="cursor-pointer">
          <BookingStatsCard title="Delivered" count={stats.completed} icon={FiCheckCircle} bgClass="bg-emerald-50" colorClass="text-emerald-600" />
        </div>
        <div onClick={() => { setStatusFilter('cancelled'); setPage(1); }} className="cursor-pointer">
          <BookingStatsCard title="Cancelled" count={stats.cancelled} icon={FiXCircle} bgClass="bg-red-50" colorClass="text-red-600" />
        </div>
        <BookingStatsCard title="Returned" count={0} icon={FiRefreshCw} bgClass="bg-orange-50" colorClass="text-orange-600" />
        <div onClick={() => { setStatusFilter('All Status'); setPage(1); }} className="cursor-pointer">
          <BookingStatsCard title="Total Orders" count={stats.total} icon={FiShoppingBag} bgClass="bg-gray-50" colorClass="text-gray-600" />
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-3 rounded-xl shadow-sm border border-gray-100 flex flex-col lg:flex-row gap-3 justify-between items-center">
        <div className="relative w-full lg:w-80">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
          <input
            type="text"
            placeholder="Search bookings..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-600 focus:outline-none focus:border-green-500 cursor-pointer"
          >
            <option>All Status</option>
            <option value="pending">Pending</option>
            <option value="confirmed">Confirmed</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </Select>

          <div className="flex items-center gap-1.5 bg-gray-50 border border-gray-200 rounded-lg px-2 py-1.5">
            <FiCalendar className="text-gray-400 w-3.5 h-3.5" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="bg-transparent text-[11px] text-gray-600 focus:outline-none w-20"
            />
            <span className="text-gray-400 text-[10px]">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="bg-transparent text-[11px] text-gray-600 focus:outline-none w-20"
            />
          </div>

          <button
            onClick={handleExport}
            className="px-4 py-2 bg-green-500 hover:bg-green-600 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors shadow-sm shadow-green-200"
          >
            <FiDownload className="w-4 h-4" /> Export
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/50">
                <th className="px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Order ID</th>
                <th className="px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Customer</th>
                <th className="px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Items</th>
                <th className="px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Total (₹)</th>
                <th className="px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Status</th>
                <th className="px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Payment</th>
                <th className="px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Order Date</th>
                <th className="px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                <tr>
                  <td colSpan="8" className="px-4 py-8 text-center text-xs text-gray-500">Loading bookings...</td>
                </tr>
              ) : bookings.length === 0 ? (
                <tr>
                  <td colSpan="8" className="px-4 py-8 text-center text-xs text-gray-500">No bookings found</td>
                </tr>
              ) : (
                bookings.map((booking) => (
                  <tr key={booking._id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                      <span className="font-bold text-gray-900 text-xs">#{booking.bookingNumber || booking._id.slice(-6).toUpperCase()}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div>
                        <p className="font-bold text-gray-900 text-xs">{booking.userId?.name || 'Guest'}</p>
                        <p className="text-[10px] text-gray-400">{booking.userId?.phone || booking.customerPhone}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-blue-600 text-[11px] font-bold">
                        {booking.items?.length || 1} items
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-bold text-gray-900 text-xs">₹{booking.finalAmount?.toLocaleString()}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider
                            ${booking.status === 'completed' ? 'bg-green-100 text-green-700' :
                          booking.status === 'cancelled' ? 'bg-red-100 text-red-700' :
                            booking.status === 'in_progress' ? 'bg-purple-100 text-purple-700' :
                              booking.status === 'worker_assigned' ? 'bg-blue-100 text-blue-700' :
                                booking.status === 'searching_worker' ? 'bg-cyan-100 text-cyan-700' :
                                  'bg-yellow-100 text-yellow-700'}`}>
                        {booking.status?.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-[11px] text-gray-600 capitalize font-medium">{booking.paymentMethod?.replace('_', ' ')}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-[10px] text-gray-600 font-medium">
                        {new Date(booking.createdAt).toLocaleDateString('en-US', {
                          year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                        })}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right relative">
                      <button 
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setActiveDropdown(activeDropdown === booking._id ? null : booking._id);
                        }}
                        className="p-1.5 text-blue-500 hover:bg-blue-50 rounded-lg transition-colors"
                      >
                        <FiMoreVertical className="w-4 h-4" />
                      </button>
                      
                      {activeDropdown === booking._id && (
                        <div className="absolute right-8 top-10 w-48 bg-white border border-gray-100 rounded-xl shadow-lg z-50 py-1 text-left">
                          <button 
                            type="button"
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); openActionModal('assign', booking); }}
                            className="w-full px-4 py-2 text-[11px] font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                          >
                            <FiCheckCircle className="w-3 h-3" /> Assign Provider
                          </button>
                          
                          <button 
                            type="button"
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); openActionModal('details', booking); }}
                            className="w-full px-4 py-2 text-[11px] font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                          >
                            <FiBox className="w-3 h-3" /> View Details
                          </button>
                          
                          <button 
                            type="button"
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); openActionModal('track', booking); }}
                            className="w-full px-4 py-2 text-[11px] font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                          >
                            <FiClock className="w-3 h-3" /> Track Booking
                          </button>
                          
                          <button 
                            type="button"
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); openActionModal('reassign', booking); }}
                            className="w-full px-4 py-2 text-[11px] font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                          >
                            <FiRefreshCw className="w-3 h-3" /> Reassign Worker
                          </button>
                          
                          <button 
                            type="button"
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); openActionModal('status', booking); }}
                            className="w-full px-4 py-2 text-[11px] font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                          >
                            <FiBox className="w-3 h-3" /> Update Status
                          </button>
                          
                          <button 
                            type="button"
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); openActionModal('payment', booking); }}
                            className="w-full px-4 py-2 text-[11px] font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                          >
                            <FiShoppingBag className="w-3 h-3" /> View Payment
                          </button>
                          
                          <div className="h-px bg-gray-100 my-1"></div>
                          
                          <button 
                            type="button"
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); openActionModal('refund', booking); }}
                            className="w-full px-4 py-2 text-[11px] font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                          >
                            <FiRefreshCw className="w-3 h-3" /> Refund / Hold
                          </button>
                          
                          <button 
                            type="button"
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); openActionModal('customer', booking); }}
                            className="w-full px-4 py-2 text-[11px] font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                          >
                            <FiSearch className="w-3 h-3" /> Contact Customer
                          </button>
                          
                          <button 
                            type="button"
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); openActionModal('worker', booking); }}
                            className="w-full px-4 py-2 text-[11px] font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                          >
                            <FiSearch className="w-3 h-3" /> Contact Worker
                          </button>
                          
                          <button 
                            type="button"
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); openActionModal('logs', booking); }}
                            className="w-full px-4 py-2 text-[11px] font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                          >
                            <FiSearch className="w-3 h-3" /> View Logs
                          </button>
                          
                          <button 
                            type="button"
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); openActionModal('note', booking); }}
                            className="w-full px-4 py-2 text-[11px] font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                          >
                            <FiCheckCircle className="w-3 h-3" /> Add Admin Note
                          </button>
                          
                          <div className="h-px bg-gray-100 my-1"></div>
                          
                          <button 
                            type="button"
                            onClick={(e) => { 
                              e.preventDefault();
                              e.stopPropagation();
                              openActionModal('cancel', booking); 
                            }} 
                            className="w-full px-4 py-2 text-[11px] font-medium text-red-600 hover:bg-red-50 flex items-center gap-2"
                          >
                            <FiXCircle className="w-3 h-3" /> Cancel Booking
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {!loading && bookings.length > 0 && (
          <Pagination
            page={page}
            totalPages={totalPages}
            totalItems={totalItems}
            limit={limit}
            currentCount={bookings.length}
            onPageChange={setPage}
            onLimitChange={(nextLimit) => {
              setLimit(nextLimit);
              setPage(1);
            }}
          />
        )}
        {request && (
          <BookingActions
            key={`${request.action}-${request.booking._id}`}
            action={request.action}
            booking={request.booking}
            onClose={() => setRequest(null)}
            onDone={fetchData}
          />
        )}
      </div>
    </motion.div>
  );
};

export default Bookings;
