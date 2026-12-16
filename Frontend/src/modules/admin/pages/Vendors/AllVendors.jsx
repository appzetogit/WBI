import React, { useState, useMemo, useEffect } from 'react';
import { FiSearch } from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Page, Card, Table, Badge, Loading, Empty, Button, Tabs, Pager } from '../ControlCenter/ui';
import { inputCls } from '../ControlCenter/helpers';
import adminVendorService from '../../../../services/adminVendorService';


const PAGE_SIZE = 20;
const TONES = { approved: 'green', pending: 'amber', rejected: 'red', suspended: 'red' };
const FILTERS = [['all', 'All'], ['pending', 'Pending'], ['pending_services', 'Service Requests'], ['approved', 'Approved'], ['suspended', 'Suspended'], ['rejected', 'Rejected']];

const AllVendors = () => {
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [filterStatus, setFilterStatus] = useState(params.get('status') || 'all');
  const [searchQuery, setSearchQuery] = useState(params.get('q') || '');

  const [page, setPage] = useState(Number(params.get('page')) || 1);

  // Kept in the URL so Back returns to the same list
  useEffect(() => {
    const next = {};
    if (filterStatus !== 'all') next.status = filterStatus;
    if (searchQuery) next.q = searchQuery;
    if (page > 1) next.page = String(page);
    setParams(next, { replace: true });
  }, [filterStatus, searchQuery, page, setParams]);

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
          approvedServices: vendor.approvedServices || [],
          pendingServicesCount: (vendor.approvedServices || []).filter((s) => s.status === 'pending').length,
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

      const matchesStatus =
        filterStatus === 'all' ||
        (filterStatus === 'pending_services' ? vendor.pendingServicesCount > 0 : vendor.approvalStatus === filterStatus);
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
    if (!window.confirm('Reject this vendor?')) return;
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

  const count = (status) => {
    if (status === 'all') return vendors.length;
    if (status === 'pending_services') return vendors.filter((v) => v.pendingServicesCount > 0).length;
    return vendors.filter((v) => v.approvalStatus === status).length;
  };
  const pages = Math.ceil(filteredVendors.length / PAGE_SIZE);
  const current = Math.min(page, Math.max(pages, 1));
  const rows = filteredVendors.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const columns = [
    { key: 'name', label: 'Vendor', render: (v) => <><div className="font-bold text-gray-900">{v.name}</div><div className="text-xs text-gray-500">{v.phone || v.email}</div>{v.phone && <div className="text-xs text-gray-400">{v.email}</div>}</> },
    { key: 'business', label: 'Business', render: (v) => <><div className="font-semibold">{v.businessName || '—'}</div><div className="text-xs text-gray-500">{(Array.isArray(v.service) ? v.service.join(', ') : v.service) || 'No service'}</div></> },
    { key: 'status', label: 'Status', render: (v) => (
      <div className="flex flex-wrap gap-1">
        <Badge tone={TONES[v.approvalStatus] || 'gray'}>{v.approvalStatus}</Badge>
        {v.pendingServicesCount > 0 && <Badge tone="amber">{v.pendingServicesCount} service pending</Badge>}
        {!v.isActive && <Badge tone="gray">login off</Badge>}
      </div>) },
    { key: 'actions', label: 'Actions', render: (v) => (
      // Buttons must not also open the vendor
      <div className="flex flex-wrap justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
        {v.approvalStatus === 'pending' && <>
          <Button onClick={() => handleApprove(v.id)}>Approve</Button>
          <Button variant="ghost" onClick={() => handleReject(v.id)}>Reject</Button>
        </>}
        {v.approvalStatus === 'approved' && <Button variant="ghost" onClick={() => handleSuspend(v.id)}>Suspend</Button>}
        <Button variant="ghost" onClick={() => handleToggleStatus(v.id, v.isActive)}>{v.isActive ? 'Disable login' : 'Enable login'}</Button>
        <Button variant="ghost" className="!text-red-600" onClick={() => handleDelete(v.id)}>Delete</Button>
      </div>) }
  ];

  return (
    <Page>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs items={FILTERS.map(([key, label]) => [key, label, loading ? undefined : count(key)])} value={filterStatus}
          onChange={(key) => { setFilterStatus(key); setPage(1); }} />
        <div className="relative w-full sm:w-72">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={searchQuery} onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }} placeholder="Search name, phone, business…" className={`${inputCls} !pl-9`} />
        </div>
      </div>
      <Card>
        {loading ? <Loading /> : !rows.length ? <Empty>No vendors found.</Empty>
          : <Table rows={rows} rowKey={(v) => v.id} columns={columns} onRowClick={(v) => navigate(`/admin/vendors/${v.id}`)} />}
        <Pager page={current} pages={pages} onPage={setPage} />
      </Card>
    </Page>
  );
};

export default AllVendors;
