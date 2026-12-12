import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FiCheck, FiX, FiEye, FiSearch, FiFilter, FiPower, FiTrash2 } from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import CardShell from '../UserCategories/components/CardShell';
import adminEngineerService from '../../../../services/adminEngineerService';
import { formatEngineerServiceLabel } from '../../utils/adminHelpers';

const AllEngineers = () => {
  const navigate = useNavigate();
  const [engineers, setEngineers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [params, setParams] = useSearchParams();
  const [filterStatus, setFilterStatus] = useState(params.get('status') || 'all');
  const [filterType, setFilterType] = useState(params.get('type') || 'all');
  const [filterAvailability, setFilterAvailability] = useState(params.get('availability') || 'all');
  const [searchQuery, setSearchQuery] = useState(params.get('q') || '');

  useEffect(() => {
    const next = Object.fromEntries(Object.entries({ status: filterStatus, type: filterType, availability: filterAvailability, q: searchQuery }).filter(([, v]) => v && v !== 'all'));
    setParams(next, { replace: true });
  }, [filterStatus, filterType, filterAvailability, searchQuery, setParams]);

  // Load engineers from backend
  useEffect(() => {
    loadEngineers();
  }, []);

  const loadEngineers = async () => {
    try {
      setLoading(true);
      const response = await adminEngineerService.getAllEngineers();
      if (response.success) {
        // Transform backend data to frontend format
        const transformedEngineers = response.data.map(engineer => ({
          id: engineer._id,
          name: engineer.name,
          email: engineer.email,
          phone: engineer.phone,
          serviceCategory: formatEngineerServiceLabel(engineer),
          approvalStatus: engineer.approvalStatus,
          aadhar: engineer.aadhar?.number,
          pan: engineer.pan?.number,
          documents: {
            aadhar: engineer.aadhar?.document,
            aadharBack: engineer.aadhar?.backDocument,
            pan: engineer.pan?.document,
            other: engineer.otherDocuments?.[0]
          },
          createdAt: engineer.createdAt,
          isActive: engineer.isActive,
          googleId: engineer.googleId,
          appleId: engineer.appleId,
          engineerType: engineer.engineerType || 'freelancer',
          online: String(engineer.status || '').toUpperCase() === 'ONLINE' || String(engineer.status || '').toUpperCase() === 'BUSY'
        }));
        setEngineers(transformedEngineers);
      } else {
        toast.error(response.message || 'Failed to load engineers');
      }
    } catch (error) {
      console.error('Error loading engineers:', error);
      toast.error('Failed to load engineers. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const filteredEngineers = useMemo(() => {
    return engineers.filter(engineer => {
      const matchesStatus = filterStatus === 'all' || engineer.approvalStatus === filterStatus;
      const matchesType = filterType === 'all' || engineer.engineerType === filterType;
      const matchesAvailability = filterAvailability === 'all' || (filterAvailability === 'online' ? engineer.online : !engineer.online);
      const matchesSearch =
        engineer.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        engineer.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        engineer.phone.includes(searchQuery) ||
        engineer.serviceCategory.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesStatus && matchesType && matchesAvailability && matchesSearch;
    });
  }, [engineers, filterStatus, filterType, filterAvailability, searchQuery]);

  const handleApprove = async (engineerId) => {
    try {
      const response = await adminEngineerService.approveEngineer(engineerId);
      if (response.success) {
        setEngineers(prev => prev.map(w =>
          w.id === engineerId ? { ...w, approvalStatus: 'approved' } : w
        ));
        toast.success('Engineer approved successfully!');
      } else {
        toast.error(response.message || 'Failed to approve engineer');
      }
    } catch (error) {
      console.error('Error approving engineer:', error);
      toast.error('Failed to approve engineer. Please try again.');
    }
  };

  const handleReject = async (engineerId) => {
    try {
      const response = await adminEngineerService.rejectEngineer(engineerId);
      if (response.success) {
        setEngineers(prev => prev.map(w =>
          w.id === engineerId ? { ...w, approvalStatus: 'rejected' } : w
        ));
        toast.success('Engineer rejected successfully.');
      } else {
        toast.error(response.message || 'Failed to reject engineer');
      }
    } catch (error) {
      console.error('Error rejecting engineer:', error);
      toast.error('Failed to reject engineer. Please try again.');
    }
  };

  const handleToggleStatus = async (engineerId, currentStatus) => {
    try {
      const newStatus = !currentStatus;
      const response = await adminEngineerService.toggleStatus(engineerId, newStatus);
      if (response.success) {
        setEngineers(prev => prev.map(w =>
          w.id === engineerId ? { ...w, isActive: newStatus } : w
        ));
        toast.success(`Engineer ${newStatus ? 'activated' : 'deactivated'} successfully`);
      } else {
        toast.error(response.message || 'Failed to update engineer status');
      }
    } catch (error) {
      console.error('Error toggling engineer status:', error);
      toast.error('Failed to update status');
    }
  };

  const handleDelete = async (engineerId) => {
    if (!window.confirm('Are you sure you want to delete this engineer? This action cannot be undone.')) {
      return;
    }

    try {
      const response = await adminEngineerService.deleteEngineer(engineerId);
      if (response.success) {
        setEngineers(prev => prev.filter(w => w.id !== engineerId));
        toast.success('Engineer deleted successfully');
      } else {
        toast.error(response.message || 'Failed to delete engineer');
      }
    } catch (error) {
      console.error('Error deleting engineer:', error);
      toast.error('Failed to delete engineer');
    }
  };

  const pendingCount = engineers.filter(w => w.approvalStatus === 'pending').length;
  const approvedCount = engineers.filter(w => w.approvalStatus === 'approved').length;
  const rejectedCount = engineers.filter(w => w.approvalStatus === 'rejected').length;

  return (
    <div className="space-y-4">
      <CardShell
        icon={FiFilter}
        title="Engineer Management"
        subtitle="Manage and verify platform engineers"
      >
        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-3">
            <div className="text-[10px] font-bold text-yellow-700 uppercase tracking-wider mb-1">Pending</div>
            <div className="text-xl font-bold text-yellow-900">{pendingCount}</div>
          </div>
          <div className="bg-green-50 border border-green-200 rounded-xl p-3">
            <div className="text-[10px] font-bold text-green-700 uppercase tracking-wider mb-1">Approved</div>
            <div className="text-xl font-bold text-green-900">{approvedCount}</div>
          </div>
          <div className="bg-red-50 border border-red-200 rounded-xl p-3">
            <div className="text-[10px] font-bold text-red-700 uppercase tracking-wider mb-1">Rejected</div>
            <div className="text-xl font-bold text-red-900">{rejectedCount}</div>
          </div>
        </div>

        {/* Search and Filter */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 relative">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input
              type="text"
              placeholder="Search engineers..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all text-xs"
            />
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            <select value={filterType} onChange={(e) => setFilterType(e.target.value)} className="px-2 py-2 rounded-lg text-xs font-bold bg-gray-100 text-gray-600">
              <option value="all">All types</option>
              <option value="vendor_engineer">Vendor engineers</option>
              <option value="freelancer">Freelancers</option>
            </select>
            <select value={filterAvailability} onChange={(e) => setFilterAvailability(e.target.value)} className="px-2 py-2 rounded-lg text-xs font-bold bg-gray-100 text-gray-600">
              <option value="all">Online + offline</option>
              <option value="online">Online</option>
              <option value="offline">Offline</option>
            </select>
            {['all', 'pending', 'approved', 'rejected', 'suspended'].map((status) => (
              <button
                key={status}
                onClick={() => setFilterStatus(status)}
                className={`px-3 py-2 rounded-lg text-xs font-bold capitalize transition-all whitespace-nowrap ${filterStatus === status
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/50">
                  <th className="px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Engineer Details</th>
                  <th className="px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Category</th>
                  <th className="px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {loading ? (
                  <tr>
                    <td colSpan="4" className="px-4 py-8 text-center text-xs text-gray-500">Loading engineers...</td>
                  </tr>
                ) : filteredEngineers.length === 0 ? (
                  <tr>
                    <td colSpan="4" className="px-4 py-8 text-center text-xs text-gray-500">No engineers found</td>
                  </tr>
                ) : (
                  filteredEngineers.map((engineer) => (
                    <tr key={engineer.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3">
                        <div>
                          <p className="font-bold text-gray-900 text-xs">{engineer.name}</p>
                          <p className="text-[10px] text-gray-500">{engineer.phone}</p>
                          <p className="text-[10px] text-gray-400">{engineer.email}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-[11px] text-blue-600 font-bold bg-blue-50 px-2 py-0.5 rounded-full uppercase tracking-wider">
                          {engineer.serviceCategory}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider border ${engineer.approvalStatus === 'approved' ? 'bg-green-50 text-green-700 border-green-100' :
                          engineer.approvalStatus === 'rejected' ? 'bg-red-50 text-red-700 border-red-100' :
                            'bg-yellow-50 text-yellow-700 border-yellow-100'
                          }`}>
                          {engineer.approvalStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          {/* View Details */}
                          <button
                            onClick={() => navigate(`/admin/engineers/${engineer.id}`)}
                            className="p-1.5 text-blue-500 hover:bg-blue-50 rounded-lg transition-colors"
                            title="View Details"
                          >
                            <FiEye className="w-3.5 h-3.5" />
                          </button>

                          {/* Toggle Active Status */}
                          <button
                            onClick={() => handleToggleStatus(engineer.id, engineer.isActive)}
                            className={`p-1.5 rounded-lg transition-colors ${engineer.isActive ? 'text-green-600 hover:bg-green-50' : 'text-gray-400 hover:bg-gray-100'}`}
                            title={engineer.isActive ? "Disable Login" : "Enable Login"}
                          >
                            <FiPower className={`w-3.5 h-3.5 ${engineer.isActive ? 'fill-current' : ''}`} />
                          </button>



                          {/* Approve/Reject (Only for pending) */}
                          {engineer.approvalStatus === 'pending' && (
                            <>
                              <button
                                onClick={() => handleApprove(engineer.id)}
                                className="p-1.5 text-green-500 hover:bg-green-50 rounded-lg transition-colors"
                                title="Approve"
                              >
                                <FiCheck className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleReject(engineer.id)}
                                className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                title="Reject"
                              >
                                <FiX className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}

                          {/* Delete Engineer */}
                          <button
                            onClick={() => handleDelete(engineer.id)}
                            className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                            title="Delete Engineer"
                          >
                            <FiTrash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </CardShell>

    </div>
  );
};

export default AllEngineers;
