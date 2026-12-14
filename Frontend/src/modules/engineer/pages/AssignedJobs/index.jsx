import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiBriefcase, FiChevronRight, FiTool } from 'react-icons/fi';
import { FaBuilding, FaStore } from 'react-icons/fa';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useWindowVirtualizer } from '@tanstack/react-virtual';
import engineerService from '../../../../services/engineerService';
import { SkeletonList } from '../../../../components/common/SkeletonLoaders';
import optimizeCloudinaryUrl from '../../../../utils/cloudinaryOptimize';
import PageHeader from '../../components/common/PageHeader';
import TabStrip from '../../components/common/TabStrip';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'assigned', label: 'Assigned' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'completed', label: 'Completed' },
];

const AssignedJobs = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState('all');

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    status,
    error,
  } = useInfiniteQuery({
    queryKey: ['engineerAssignedJobs', filter],
    refetchOnMount: 'always',
    queryFn: async ({ pageParam = 1 }) => {
      const response = await engineerService.getAssignedJobs({
        page: pageParam,
        limit: 10,
        status: filter,
      });
      if (!response.success) throw new Error('Failed to fetch jobs');
      return {
        jobs: response.jobs || response.data || [],
        pagination: response.pagination || { page: 1, pages: 1 },
        counts: response.counts || { all: 0, assigned: 0, in_progress: 0, completed: 0 },
      };
    },
    getNextPageParam: (lastPage) => (
      lastPage.pagination.page < lastPage.pagination.pages
        ? lastPage.pagination.page + 1
        : undefined
    ),
  });

  const jobs = useMemo(() => (data ? data.pages.flatMap((page) => page.jobs) : []), [data]);
  const counts = data?.pages[0]?.counts || { all: 0, assigned: 0, in_progress: 0, completed: 0 };
  const loading = status === 'pending';
  const shouldVirtualize = jobs.length >= 50;

  const rowVirtualizer = useWindowVirtualizer({
    count: shouldVirtualize ? jobs.length : 0,
    estimateSize: () => 104,
    overscan: 8,
  });

  useEffect(() => {
    const handleUpdate = () => {
      queryClient.invalidateQueries({ queryKey: ['engineerAssignedJobs'] });
    };
    const events = ['workerJobsUpdated', 'engineerJobsUpdated'];
    events.forEach((name) => window.addEventListener(name, handleUpdate));
    return () => events.forEach((name) => window.removeEventListener(name, handleUpdate));
  }, [queryClient]);

  useEffect(() => {
    if (!hasNextPage || isFetchingNextPage || loading) return;

    if (shouldVirtualize) {
      const [lastItem] = [...rowVirtualizer.getVirtualItems()].reverse();
      if (lastItem && lastItem.index >= jobs.length - 4) fetchNextPage();
      return;
    }

    const handleScroll = () => {
      const remaining = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
      if (remaining < 360) fetchNextPage();
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [fetchNextPage, hasNextPage, isFetchingNextPage, jobs.length, loading, rowVirtualizer, shouldVirtualize]);

  const getStatusConfig = (jobStatus) => {
    const normalized = (jobStatus || '').toLowerCase();
    switch (normalized) {
      case 'assigned':
      case 'confirmed':
      case 'accepted':
        return { label: 'Assigned', bg: 'bg-[#16A34A]', text: 'text-white' };
      case 'in_progress':
      case 'journey_started':
      case 'visited':
      case 'on_the_way':
      case 'started':
      case 'reached':
      case 'travelling':
      case 'arrived':
      case 'completion_submitted':
      case 'admin_review':
      case 'on_hold':
      case 'escalated':
      case 'revision_required':
        return { label: 'In Progress', bg: 'bg-[#F97316]', text: 'text-white' };
      case 'completed':
      case 'work_done':
      case 'paid':
      case 'worker_paid':
      case 'closed':
        return { label: 'Completed', bg: 'bg-[#64748B]', text: 'text-white' };
      case 'pending':
      case 'pending_acceptance':
        return { label: 'New', bg: 'bg-[#0D9488]', text: 'text-white' };
      case 'cancelled':
      case 'rejected':
        return { label: 'Cancelled', bg: 'bg-[#EF4444]', text: 'text-white' };
      default:
        return { label: jobStatus || 'Pending', bg: 'bg-[#64748B]', text: 'text-white' };
    }
  };

  const formatVisit = (job) => {
    const isB2B = job.isB2BJob || job.jobType === 'b2b';
    if (!isB2B) return formatTime(job.scheduledDate);
    const date = new Date(job.scheduledDate);
    if (Number.isNaN(date.getTime())) return 'N/A';
    const day = date.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
    return job.scheduledTime ? `${day}, ${job.scheduledTime}` : day;
  };

  const getJobType = (job) => {
    if (job.isOpsJob) return { label: 'Vendor', Icon: FaStore, tag: 'bg-indigo-50 text-indigo-700' };
    if (job.isB2BJob || job.jobType === 'b2b') return { label: 'B2B', Icon: FaBuilding, tag: 'bg-cyan-50 text-cyan-700' };
    return { label: 'Onsite', Icon: FiTool, tag: 'bg-teal-50 text-teal-700' };
  };

  const formatTime = (dateString) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return 'N/A';

    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const timeStr = date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

    if (date.toDateString() === today.toDateString()) return `Today, ${timeStr}`;
    if (date.toDateString() === tomorrow.toDateString()) return `Tomorrow, ${timeStr}`;
    return `${date.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}, ${timeStr}`;
  };

  const renderJobCard = (job) => {
    const statusConfig = getStatusConfig(job.status);
    const serviceIcon = job.serviceId?.categoryIcon || job.serviceId?.iconUrl;
    const { label: typeLabel, Icon: TypeIcon, tag: typeTag } = getJobType(job);

    return (
      <div
        key={job._id}
        onClick={() => {
          // Each job family has its own detail route and its own API. Opening a
          // B2B job on /engineer/job/:id hits the B2C booking endpoint and 404s.
          if (job.isOpsJob) return navigate(`/engineer/ops-jobs/${job._id}`);
          if (job.isB2BJob || job.jobType === 'b2b') return navigate(`/engineer/b2b-jobs/${job._id}`);
          return navigate(`/engineer/job/${job._id}`);
        }}
        className="bg-white rounded-2xl p-3 shadow-sm border border-gray-100 cursor-pointer active:scale-[0.99] transition-transform"
      >
        <div className="flex gap-3">
          <div className="w-10 h-10 bg-teal-50 rounded-xl flex items-center justify-center shrink-0">
            {serviceIcon ? (
              <img
                fetchPriority="low"
                loading="lazy"
                src={optimizeCloudinaryUrl(serviceIcon, { width: 400 })}
                alt="service"
                className="w-6 h-6 object-contain"
              />
            ) : (
              <TypeIcon className="w-4 h-4 text-teal-600" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <span className={`inline-block text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md mb-1 ${typeTag}`}>
              {typeLabel}
            </span>
            <div className="flex justify-between items-start gap-2">
              <h3 className="font-bold text-gray-900 text-card leading-tight truncate">
                {job.serviceName || job.serviceId?.title || (job.isOpsJob ? 'Vendor project job' : 'Service Task')}
              </h3>
              <span className={`${statusConfig.bg} ${statusConfig.text} text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0`}>
                {statusConfig.label}
              </span>
            </div>

            <p className="text-gray-500 text-xs font-medium truncate mt-0.5">
              {job.address?.city
                ? `${job.address.addressLine1 ? `${job.address.addressLine1}, ` : ''}${job.address.city}`
                : job.city || 'Location unavailable'}
            </p>

            <div className="flex items-center gap-2 mt-2 pt-2 border-t border-gray-50">
              <span className="font-bold text-gray-900 text-body">₹{Number(job.finalAmount || job.basePrice || 0).toLocaleString()}</span>
              <span className="flex-1 text-right text-gray-500 text-caption font-medium">{formatVisit(job)}</span>
              <FiChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderJobs = () => {
    if (!shouldVirtualize) return jobs.map((job) => renderJobCard(job));

    return rowVirtualizer.getVirtualItems().map((virtualRow) => {
      const job = jobs[virtualRow.index];
      return (
        <div
          key={job._id}
          data-index={virtualRow.index}
          ref={rowVirtualizer.measureElement}
          className="absolute left-0 top-0 w-full pb-3"
          style={{ transform: `translateY(${virtualRow.start}px)` }}
        >
          {renderJobCard(job)}
        </div>
      );
    });
  };

  return (
    <div className="min-h-screen bg-[#F8FCFC] font-sans pb-4">
      <div className="sticky top-0 z-40">
        <PageHeader title="My Jobs" />
        <TabStrip
          tabs={FILTERS.map((tab) => ({
            ...tab,
            count: counts?.[tab.id] || (tab.id === 'in_progress' ? counts?.inProgress : 0) || 0,
          }))}
          active={filter}
          onChange={setFilter}
        />
      </div>

      <main className="px-4 py-3">
        {loading ? (
          <SkeletonList count={5} cardHeight="96px" />
        ) : error ? (
          <div className="text-center py-8 text-red-500 bg-white rounded-2xl border border-red-100 shadow-sm">
            <p className="text-body font-semibold">{error?.message || 'Failed to load jobs'}</p>
            <button
              onClick={() => queryClient.invalidateQueries({ queryKey: ['engineerAssignedJobs'] })}
              className="mt-2 text-body font-bold text-teal-600"
            >
              Try Again
            </button>
          </div>
        ) : jobs.length === 0 ? (
          <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mb-2">
              <FiBriefcase className="w-5 h-5 text-gray-300" />
            </div>
            <h3 className="text-gray-900 font-bold text-card">No jobs found</h3>
            <p className="text-gray-500 text-body">You have no {filter !== 'all' ? `${filter.replace('_', ' ')} ` : ''}jobs.</p>
          </div>
        ) : (
          <div
            className={shouldVirtualize ? 'relative' : 'space-y-3'}
            style={shouldVirtualize ? { height: `${rowVirtualizer.getTotalSize()}px` } : undefined}
          >
            {renderJobs()}
            {isFetchingNextPage && (
              <div className="py-4 flex justify-center">
                <div className="w-6 h-6 border-2 border-teal-500 border-t-transparent rounded-full animate-spin" />
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};

export default AssignedJobs;
