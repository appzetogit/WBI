import React, { useState, useMemo, useEffect } from 'react';
import { FiCheck, FiX, FiEye, FiSearch, FiFilter, FiDownload, FiPower, FiTrash2, FiPauseCircle } from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import { useNavigate, useSearchParams } from 'react-router-dom';
import CardShell from '../UserCategories/components/CardShell';
import adminVendorService from '../../../../services/adminVendorService';


const AllVendors = () => {
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [filterStatus, setFilterStatus] = useState(params.get('status') || 'all');
  const [searchQuery, setSearchQuery] = useState(params.get('q') || '');

  // Kept in the URL so Back returns to the same list
  useEffect(() => {
    const next = {};
    if (filterStatus !== 'all') next.status = filterStatus;
    if (searchQuery) next.q = searchQuery;
    setParams(next, { replace: true });
  }, [filterStatus, searchQuery, setParams]);

  useEffect(() => {
    loadVendors();
  }, []);

  const loadVendors = async () => {
    try {
      setLoading(true);
      // Filtering happens in the browser, so load every vendor (the API caps a page at 500).
      const response = await adminVendorService.getAllVendors({ limit: 500 });
      const total = response.pagination?.total || 0;
      if (total > (response.data || []).length) {
        toast(`Showing the newest ${response.data.length} of ${total} vendors. Use search to find older ones.`, { icon: 'ℹ️' });
      }
      if (response.success) {
        const transformedVendors = response.data.map((vendor) => ({
          id: vendor._id,
          name: vendor.name,
          email: vendor.email,
          phone: vendor.phone,
          businessName: vendor.businessName,
          service: vendor.service,
          approvalStatus: vendor.approvalStatus,
          createdAt: vendor.createdAt,
          isActive: vendor.isActive,
          googleId: vendor.googleId,
          appleId: vendor.appleId
        }));
        setVendors(transformedVendors);
      } else {
        toast.error(response.message || 'Failed to load vendors');
      }
    } catch (error) {
      console.error('Error loading vendors:', error);
      toast.error(error.response?.data?.message || 'Failed to load vendors. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const filteredVendors = useMemo(() => {
    return vendors.filter((vendor) => {
      const serviceString = Array.isArray(vendor.service)
        ? vendor.service.join(' ')
        : (vendor.service || '');

      const matchesStatus = filterStatus === 'all' || vendor.approvalStatus === filterStatus;
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        (vendor.name || '').toLowerCase().includes(q) ||
        (vendor.email || '').toLowerCase().includes(q) ||
        String(vendor.phone || '').includes(searchQuery) ||
        serviceString.toLowerCase().includes(q) ||
        (vendor.businessName || '').toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [vendors, filterStatus, searchQuery]);

  const handleApprove = async (vendorId) => {
    try {
      const response = await adminVendorService.approveVendor(vendorId);
      if (response.success) {
        setVendors((prev) => prev.map((v) => (v.id === vendorId ? { ...v, approvalStatus: 'approved' } : v)));
        toast.success('Vendor approved successfully!');
      } else {
        toast.error(response.message || 'Failed to approve vendor');
      }
    } catch (error) {
      console.error('Error approving vendor:', error);
      toast.error(error.response?.data?.message || 'Failed to approve vendor. Please try again.');
    }
  };

  const handleReject = async (vendorId) => {
    try {
      const response = await adminVendorService.rejectVendor(vendorId);
      if (response.success) {
        setVendors((prev) => prev.map((v) => (v.id === vendorId ? { ...v, approvalStatus: 'rejected' } : v)));
        toast.success('Vendor rejected successfully.');
      } else {
        toast.error(response.message || 'Failed to reject vendor');
      }
    } catch (error) {
      console.error('Error rejecting vendor:', error);
      toast.error(error.response?.data?.message || 'Failed to reject vendor. Please try again.');
    }
  };

  const handleToggleStatus = async (vendorId, currentStatus) => {
    try {
      const newStatus = !currentStatus;
      const response = await adminVendorService.toggleStatus(vendorId, newStatus);
      if (response.success) {
        setVendors((prev) => prev.map((v) => (v.id === vendorId ? { ...v, isActive: newStatus } : v)));
        toast.success(`Vendor ${newStatus ? 'activated' : 'deactivated'} successfully`);
      } else {
        toast.error(response.message || 'Failed to update vendor status');
      }
    } catch (error) {
      console.error('Error toggling vendor status:', error);
      toast.error(error.response?.data?.message || 'Failed to update status');
    }
  };

  const handleSuspend = async (vendorId) => {
    const reason = window.prompt('Reason for suspending this vendor (required). The vendor loses access immediately.');
    if (reason === null) return;
    if (!reason.trim()) {
      toast.error('A reason is required to suspend a vendor');
      return;
    }
    try {
      const response = await adminVendorService.suspendVendor(vendorId, reason.trim());
      setVendors((prev) => prev.map((v) => (v.id === vendorId ? { ...v, approvalStatus: 'suspended', isActive: false } : v)));
      // The API says how many open jobs the vendor still holds.
      if (response.openJobs) toast(response.message, { icon: '⚠️', duration: 8000 });
      else toast.success(response.message || 'Vendor suspended');
    } catch (error) {
      console.error('Error suspending vendor:', error);
      toast.error(error.response?.data?.message || 'Failed to suspend vendor');
    }
  };

  const handleDelete = async (vendorId) => {
    if (!window.confirm('Are you sure you want to delete this vendor? This action cannot be undone.')) {
      return;
    }
    try {
      const response = await adminVendorService.deleteVendor(vendorId);
      if (response.success) {
        setVendors((prev) => prev.filter((v) => v.id !== vendorId));
        toast.success('Vendor deleted successfully');
      } else {
        toast.error(response.message || 'Failed to delete vendor');
      }
    } catch (error) {
      console.error('Error deleting vendor:', error);
      toast.error(error.response?.data?.message || 'Failed to delete vendor');
    }
  };

  const pendingCount = vendors.filter((v) => v.approvalStatus === 'pending').length;
  const approvedCount = vendors.filter((v) => v.approvalStatus === 'approved').length;
  const rejectedCount = vendors.filter((v) => v.approvalStatus === 'rejected').length;

  return (
    <div className="space-y-4">
      <CardShell icon={FiFilter} title="Vendor Management" subtitle="Manage and verify platform vendors">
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

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 relative">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input
              type="text"
              placeholder="Search vendors..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all text-xs"
            />
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {['all', 'pending', 'approved', 'rejected'].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setFilterStatus(status)}
                className={`px-3 py-2 rounded-lg text-xs font-bold capitalize transition-all whitespace-nowrap ${
                  filterStatus === status
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/50">
                  <th className="px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Vendor Details</th>
                  <th className="px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Business Info</th>
                  <th className="px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {loading ? (
                  <tr>
                    <td colSpan="4" className="px-4 py-8 text-center text-xs text-gray-500">Loading vendors...</td>
                  </tr>
                ) : filteredVendors.length === 0 ? (
                  <tr>
                    <td colSpan="4" className="px-4 py-8 text-center text-xs text-gray-500">No vendors found</td>
                  </tr>
                ) : (
                  filteredVendors.map((vendor) => (
                    <tr key={vendor.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3">
                        <div>
                          <p className="font-bold text-gray-900 text-xs">{vendor.name}</p>
                          <p className="text-[10px] text-gray-500">{vendor.phone}</p>
                          <p className="text-[10px] text-gray-400">{vendor.email}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div>
                          <p className="font-bold text-gray-800 text-xs">{vendor.businessName || 'N/A'}</p>
                          <p className="text-[10px] text-blue-600 font-medium">
                            {Array.isArray(vendor.service) ? vendor.service.join(', ') : (vendor.service || 'No service')}
                          </p>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider border ${
                          vendor.approvalStatus === 'approved'
                            ? 'bg-green-50 text-green-700 border-green-100'
                            : vendor.approvalStatus === 'rejected'
                              ? 'bg-red-50 text-red-700 border-red-100'
                              : 'bg-yellow-50 text-yellow-700 border-yellow-100'
                        }`}>
                          {vendor.approvalStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => navigate(`/admin/vendors/${vendor.id}`)}
                            className="p-1.5 text-blue-500 hover:bg-blue-50 rounded-lg transition-colors"
                            title="View Details"
                          >
                            <FiEye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(vendor.id, vendor.isActive)}
                            className={`p-1.5 rounded-lg transition-colors ${vendor.isActive ? 'text-green-600 hover:bg-green-50' : 'text-gray-400 hover:bg-gray-100'}`}
                            title={vendor.isActive ? 'Disable Login' : 'Enable Login'}
                          >
                            <FiPower className={`w-3.5 h-3.5 ${vendor.isActive ? 'fill-current' : ''}`} />
                          </button>
                          {vendor.approvalStatus === 'pending' && (
                            <>
                              <button type="button" onClick={() => handleApprove(vendor.id)} className="p-1.5 text-green-500 hover:bg-green-50 rounded-lg transition-colors" title="Approve">
                                <FiCheck className="w-3.5 h-3.5" />
                              </button>
                              <button type="button" onClick={() => handleReject(vendor.id)} className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors" title="Reject">
                                <FiX className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          {vendor.approvalStatus === 'approved' && (
                            <button type="button" onClick={() => handleSuspend(vendor.id)} className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg transition-colors" title="Suspend Vendor">
                              <FiPauseCircle className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button type="button" onClick={() => handleDelete(vendor.id)} className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors" title="Delete Vendor">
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

export default AllVendors;
