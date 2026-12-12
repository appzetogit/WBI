import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { FiStar } from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import reviewService from '../../services/reviewService';
import Select from '../../components/common/Select';
import Pagination from '../../components/common/Pagination';
import { Page, Card, Table, Badge, Button, Tabs, Loading, Empty } from '../ControlCenter/ui';
import { inputCls } from '../ControlCenter/helpers';

const PAGE_SIZE = 10;
const STATUSES = [['', 'All'], ['pending', 'Pending'], ['approved', 'Approved'], ['hidden', 'Hidden'], ['rejected', 'Rejected']];
const TONES = { approved: 'green', pending: 'amber', rejected: 'red', hidden: 'gray' };
const shownStatus = (status) => (status === 'active' ? 'approved' : status);

const Stars = ({ rating }) => (
  <div className="flex gap-0.5" aria-label={`${rating} out of 5`}>
    {[1, 2, 3, 4, 5].map((star) => (
      <FiStar key={star} className={`w-4 h-4 ${star <= rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'}`} />
    ))}
  </div>
);

const ReviewsPage = () => {
  const [reviews, setReviews] = useState([]);
  const [stats, setStats] = useState({ summary: null, byStatus: [] });
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ page: 1, status: '', rating: '' });
  const [total, setTotal] = useState(0);

  const load = useCallback(async () => {
    try {
      const [list, counts] = await Promise.all([
        reviewService.getAllReviews({ ...filters, limit: PAGE_SIZE }),
        reviewService.getReviewStats()
      ]);
      setReviews(list.data || []);
      setTotal(list.pagination?.total || 0);
      setStats({ summary: counts.stats, byStatus: counts.statusStats || [] });
      // Removing the last review on a page leaves it empty
      if (!list.data?.length && filters.page > 1) setFilters((f) => ({ ...f, page: f.page - 1 }));
    } catch {
      toast.error('Failed to load reviews');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const setStatus = async (id, status, done) => {
    try {
      await reviewService.updateReviewStatus(id, status);
      toast.success(done);
      load();
    } catch {
      toast.error('Could not update the review');
    }
  };

  const count = (key) => (key
    ? stats.byStatus.filter((s) => shownStatus(s._id) === key).reduce((sum, s) => sum + s.count, 0)
    : stats.summary?.totalReviews || 0);

  const columns = [
    { key: 'customer', label: 'Customer', render: (r) => <><div className="font-bold text-gray-900">{r.userId?.name || 'Deleted user'}</div><div className="text-xs text-gray-500">{r.userId?.phone}</div></> },
    { key: 'review', label: 'Review', render: (r) => (
      <div className="max-w-md space-y-1">
        <Stars rating={r.rating} />
        {r.review && <p>{r.review}</p>}
        <p className="text-xs text-gray-400">{new Date(r.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
      </div>) },
    { key: 'about', label: 'About', render: (r) => {
      const who = [r.serviceId?.title, r.vendorId?.businessName || r.vendorId?.name, r.workerId?.name].filter(Boolean);
      return (
        <>
          <div>{who.join(' · ') || (r.bookingId ? '' : '—')}</div>
          {r.bookingId && <Link to={`/admin/bookings/${r.bookingId._id}`} className="text-xs font-bold text-[#10AFA5]">Booking {r.bookingId.bookingNumber}</Link>}
        </>);
    } },
    { key: 'status', label: 'Status', render: (r) => <Badge tone={TONES[shownStatus(r.status)] || 'gray'}>{shownStatus(r.status)}</Badge> },
    { key: 'actions', label: 'Actions', render: (r) => (
      <div className="flex flex-wrap justify-end gap-1.5">
        {r.status === 'pending' && <>
          <Button onClick={() => setStatus(r._id, 'approved', 'Review approved')}>Approve</Button>
          <Button variant="ghost" onClick={() => setStatus(r._id, 'rejected', 'Review rejected')}>Reject</Button>
        </>}
        {shownStatus(r.status) === 'approved' && <Button variant="ghost" onClick={() => setStatus(r._id, 'hidden', 'Review hidden')}>Hide</Button>}
        {['hidden', 'rejected'].includes(r.status) && <Button variant="ghost" onClick={() => setStatus(r._id, 'approved', 'Review is visible')}>Show</Button>}
        <Button variant="ghost" className="!text-red-600" onClick={() => window.confirm('Delete this review?') && setStatus(r._id, 'deleted', 'Review deleted')}>Delete</Button>
      </div>) }
  ];

  return (
    <Page>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs items={STATUSES.map(([key, label]) => [key, label, stats.summary ? count(key) : undefined])} value={filters.status}
          onChange={(status) => setFilters({ ...filters, status, page: 1 })} />
        <div className="flex items-center gap-3">
          {stats.summary && (
            <span className="flex items-center gap-1 text-sm text-gray-500">
              Average <b className="text-gray-900">{Number(stats.summary.averageRating || 0).toFixed(1)}</b>
              <FiStar className="w-4 h-4 text-yellow-400 fill-yellow-400" />
            </span>
          )}
          <Select value={filters.rating} onChange={(e) => setFilters({ ...filters, rating: e.target.value, page: 1 })} className={`${inputCls} !w-36`}>
            <option value="">All ratings</option>
            {[5, 4, 3, 2, 1].map((n) => <option key={n} value={String(n)}>{n} star{n > 1 ? 's' : ''}</option>)}
          </Select>
        </div>
      </div>
      <Card>
        {loading ? <Loading /> : !reviews.length ? <Empty>No reviews found.</Empty> : <Table rows={reviews} columns={columns} />}
        {total > PAGE_SIZE && (
          <Pagination page={filters.page} totalPages={Math.ceil(total / PAGE_SIZE)} totalItems={total} limit={PAGE_SIZE} label="reviews"
            onPageChange={(page) => setFilters({ ...filters, page })} activeClass="bg-[#10AFA5] text-white" />
        )}
      </Card>
    </Page>
  );
};

export default ReviewsPage;
