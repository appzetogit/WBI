import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, IndianRupee, CheckCircle2, XCircle, Play, Flag, ChevronRight, Store } from 'lucide-react';
import api from '../../../../services/api';
import PageHeader from '../../components/common/PageHeader';
import TabStrip from '../../components/common/TabStrip';

const TABS = [
  { id: 'pending', label: 'New Requests' },
  { id: 'active', label: 'Active' },
  { id: 'all', label: 'All' },
];

const EMPTY_TEXT = {
  pending: 'New jobs from your vendor will appear here.',
  active: 'Jobs you have accepted will appear here.',
  all: 'Jobs your vendor assigns to you will appear here.',
};

/**
 * Engineer Ops Jobs — requests assigned by vendor after Business Intake accept.
 */
const OpsJobs = () => {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('pending');
  const [acting, setActing] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (filter === 'pending') params.status = 'pending';
      else if (filter === 'active') params.status = 'active';
      const res = await api.get('/engineers/ops-jobs', { params });
      setJobs(res.data?.data || []);
    } catch (e) {
      setError(e.response?.data?.message || 'Failed to load jobs');
      setJobs([]);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  // Live assign push
  useEffect(() => {
    const handler = () => load();
    window.addEventListener('ops:job_assigned', handler);
    return () => window.removeEventListener('ops:job_assigned', handler);
  }, [load]);

  const act = async (id, action) => {
    setActing(id);
    try {
      await api.post(`/engineers/ops-jobs/${id}/${action}`, action === 'reject' ? { reason: 'Unavailable' } : {});
      await load();
    } catch (e) {
      alert(e.response?.data?.message || 'Action failed');
    } finally {
      setActing(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FCFC]">
      <div className="sticky top-0 z-30">
        <PageHeader title="Vendor Jobs" onBack={() => navigate('/engineer/dashboard')} />
        <TabStrip tabs={TABS} active={filter} onChange={setFilter} />
      </div>

      <main className="px-4 py-3">
      {error && <div className="mb-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{error}</div>}

      {loading ? (
        <div className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="h-28 bg-white rounded-2xl animate-pulse" />)}</div>
      ) : jobs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-5 py-8 text-center">
          <div className="w-12 h-12 rounded-full bg-teal-50 text-teal-600 flex items-center justify-center mx-auto mb-3">
            <Store className="w-5 h-5" />
          </div>
          <h3 className="text-card font-bold text-gray-900">No jobs yet</h3>
          <p className="text-body text-gray-500 mt-0.5">{EMPTY_TEXT[filter]}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {jobs.map((job) => (
            <div
              key={job._id}
              role="button"
              tabIndex={0}
              onClick={() => navigate(`/engineer/ops-jobs/${job._id}`)}
              onKeyDown={(e) => e.key === 'Enter' && navigate(`/engineer/ops-jobs/${job._id}`)}
              className="bg-white rounded-2xl border border-gray-100 p-3 shadow-sm cursor-pointer active:scale-[0.99] transition-transform"
            >
              <div className="flex justify-between gap-2 mb-2">
                <div className="min-w-0">
                  <p className="text-caption font-mono text-gray-400">{job.jobCode}</p>
                  <h3 className="text-card font-bold text-gray-900 truncate">{job.title}</h3>
                </div>
                <span className="text-[10px] font-bold uppercase px-2 py-1 rounded-md bg-teal-50 text-teal-700 h-fit shrink-0">
                  {String(job.status).replace(/_/g, ' ')}
                </span>
              </div>
              <div className="text-body text-gray-600 space-y-1 mb-2">
                <p>{job.clientName || 'Client'}</p>
                {(job.city || job.address) && (
                  <p className="flex items-center gap-1 text-xs">
                    <MapPin className="h-3.5 w-3.5" /> {job.address || job.city}
                  </p>
                )}
                {job.budget > 0 && (
                  <p className="flex items-center gap-1 text-body font-bold text-gray-900">
                    <IndianRupee className="h-3.5 w-3.5" /> {job.budget.toLocaleString('en-IN')}
                  </p>
                )}
              </div>

              {job.status === 'pending_acceptance' && (
                <div className="flex gap-2">
                  <button
                    disabled={acting === job._id}
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(`/engineer/ops-jobs/${job._id}`);
                    }}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 text-body font-bold text-white bg-teal-600 rounded-xl"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Review & Accept
                  </button>
                  <button
                    disabled={acting === job._id}
                    onClick={(e) => { e.stopPropagation(); act(job._id, 'reject'); }}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 text-body font-bold text-red-700 border border-red-200 rounded-xl"
                  >
                    <XCircle className="h-4 w-4" /> Reject
                  </button>
                </div>
              )}
              {job.status === 'accepted' && (
                <button
                  disabled={acting === job._id}
                  onClick={(e) => { e.stopPropagation(); act(job._id, 'start'); }}
                  className="w-full flex items-center justify-center gap-1.5 py-2 text-body font-bold text-white bg-teal-600 rounded-xl"
                >
                  <Play className="h-4 w-4" /> Start Job
                </button>
              )}
              {job.status === 'in_progress' && (
                <button
                  disabled={acting === job._id}
                  onClick={(e) => { e.stopPropagation(); act(job._id, 'complete'); }}
                  className="w-full flex items-center justify-center gap-1.5 py-2 text-body font-bold text-white bg-teal-600 rounded-xl"
                >
                  <Flag className="h-4 w-4" /> Mark Complete
                </button>
              )}
              <p className="text-caption text-teal-600 font-bold flex items-center justify-end gap-1 pt-2">
                View progress & payment <ChevronRight className="h-3.5 w-3.5" />
              </p>
            </div>
          ))}
        </div>
      )}
      </main>
    </div>
  );
};

export default OpsJobs;
