import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams, useSearchParams, Link } from 'react-router-dom';
import { FiArrowLeft, FiDownload, FiExternalLink, FiEye } from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import adminVendorService from '../../../../services/adminVendorService';
import DocumentPreviewModal from '../../../../components/documents/DocumentPreviewModal';
import VendorCommercials from '../../components/people/VendorCommercials';
import { hasAdminPermission } from '../../utils/adminPermissions';
import { Card, Button, Table, Loading, ErrorBox, Empty, Badge } from '../ControlCenter/ui';
import { useApi, errMsg, inr, when, statusTone } from '../ControlCenter/helpers';
import WalletModal from '../Wallets/WalletModal';

const display = (value) => {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.length ? value.join(', ') : '—';
  return String(value);
};

const formatDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatAddress = (address = {}) => {
  const parts = [
    address.fullAddress,
    address.addressLine1,
    address.addressLine2,
    address.landmark,
    address.city,
    address.state,
    address.pincode
  ].filter(Boolean);
  return parts.length ? [...new Set(parts)].join(', ') : '—';
};

const DetailField = ({ label, children }) => (
  <div>
    <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">{label}</label>
    <div className="text-sm text-gray-900 break-words">{children ?? '—'}</div>
  </div>
);

const SectionTitle = ({ children }) => (
  <h4 className="text-xs font-black uppercase tracking-wider text-gray-500 border-b border-gray-100 pb-2 mb-3">{children}</h4>
);

const DocThumb = ({ label, url, number, status, onPreview }) => {
  if (!url) return null;
  const isPdf = /\.pdf(\?|$)/i.test(String(url)) || String(url).toLowerCase().includes('/raw/upload') || String(url).includes('application/pdf');
  return (
    <div className="rounded-xl border border-gray-100 overflow-hidden bg-gray-50">
      <div className="px-3 py-2 flex items-center justify-between gap-2 border-b border-gray-100 bg-white">
        <div className="min-w-0">
          <p className="text-xs font-bold text-gray-800 truncate">{label}</p>
          {number ? <p className="text-[10px] text-gray-500 font-mono mt-0.5">{number}</p> : null}
          {status ? (
            <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border bg-amber-50 text-amber-700 border-amber-100">
              {String(status).replace(/_/g, ' ')}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button type="button" onClick={() => onPreview?.({ url, title: label })} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg" title="Preview">
            <FiEye className="w-3.5 h-3.5" />
          </button>
          <a href={url} target="_blank" rel="noopener noreferrer" className="p-1.5 text-gray-600 hover:bg-gray-100 rounded-lg" title="Open">
            <FiExternalLink className="w-3.5 h-3.5" />
          </a>
          <a href={url} download target="_blank" rel="noopener noreferrer" className="p-1.5 text-gray-600 hover:bg-gray-100 rounded-lg" title="Download">
            <FiDownload className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
      <button type="button" onClick={() => onPreview?.({ url, title: label })} className="block w-full text-left">
        {isPdf ? (
          <div className="h-40 flex items-center justify-center text-xs font-semibold text-gray-500 bg-slate-100">
            PDF document — click to preview
          </div>
        ) : (
          <img
            src={url}
            alt={label}
            className="w-full h-40 object-cover bg-white"
            loading="lazy"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
              const fallback = e.currentTarget.nextElementSibling;
              if (fallback) fallback.classList.remove('hidden');
            }}
          />
        )}
        <div className="hidden h-40 flex items-center justify-center text-xs font-semibold text-gray-500 bg-slate-100 px-3 text-center">
          Preview unavailable — use Open / Download
        </div>
      </button>
    </div>
  );
};

const getStatusBadge = (status) => <Badge tone={statusTone(status)}>{String(status || 'pending')}</Badge>;

const TABS = [['profile', 'Profile'], ['documents', 'Documents'], ['bookings', 'Bookings'], ['wallet', 'Wallet']];

const VendorBookingsTab = ({ vendorId }) => {
  const list = useApi(`/admin/vendors/${vendorId}/bookings`, { limit: 50 });
  if (list.error) return <ErrorBox error={list.error} onRetry={list.reload} />;
  if (!list.data) return <Loading />;
  if (!list.data.length) return <Empty>No bookings yet.</Empty>;
  return (
    <Table
      rows={list.data}
      columns={[
        { key: 'bookingNumber', label: 'Booking', render: (b) => <Link className="text-blue-600 font-semibold hover:underline" to={`/admin/bookings/${b._id}`}>{b.bookingNumber || b._id.slice(-6)}</Link> },
        { key: 'service', label: 'Service', render: (b) => b.serviceId?.title || b.serviceName || '—' },
        { key: 'customer', label: 'Customer', render: (b) => b.userId?.name || '—' },
        { key: 'status', label: 'Status', render: (b) => <Badge tone={statusTone(b.status)}>{String(b.status).replace(/_/g, ' ')}</Badge> },
        { key: 'finalAmount', label: 'Amount', render: (b) => inr(b.finalAmount) },
        { key: 'createdAt', label: 'Booked', render: (b) => when(b.createdAt) },
      ]}
    />
  );
};

const VendorWalletTab = ({ vendorId }) => {
  const [open, setOpen] = useState(false);
  const wallet = useApi(`/admin/wallets/vendor/${vendorId}`);
  if (wallet.error) return <ErrorBox error={wallet.error} onRetry={wallet.reload} />;
  if (!wallet.data) return <Loading />;
  return (
    <div className="flex flex-wrap items-end gap-8">
      <div>
        <div className="text-xs font-bold uppercase text-gray-400">Earnings</div>
        <div className="text-2xl font-extrabold">{inr(wallet.data.balance)}</div>
      </div>
      <div>
        <div className="text-xs font-bold uppercase text-gray-400">Dues owed to you</div>
        <div className="text-2xl font-extrabold">{inr(wallet.data.dues)}</div>
      </div>
      <Button onClick={() => setOpen(true)}>{hasAdminPermission('wallet.manage') ? 'Manage wallet' : 'View history'}</Button>
      {open && <WalletModal type="vendor" id={vendorId} onClose={() => setOpen(false)} onChanged={wallet.reload} />}
    </div>
  );
};

const VendorDetail = () => {
  const { vendorId } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([key]) => key === params.get('tab')) ? params.get('tab') : 'profile';
  const [selectedVendor, setSelectedVendor] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [docPreview, setDocPreview] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const response = await adminVendorService.getVendorDetails(vendorId);
      if (!response.success) throw new Error(response.message);
      const full = response.data?.vendor || {};
      const bankAccounts = response.data?.bankAccounts || full.bankAccounts || [];
      setSelectedVendor({
        ...full,
        id: full._id || vendorId,
        documents: response.data?.documents || full.documents || [],
        primaryBank: full.primaryBank || bankAccounts[0] || null,
        stats: response.data?.stats || {},
      });
    } catch (e) {
      setError(errMsg(e, 'Failed to load vendor'));
    }
  }, [vendorId]);

  useEffect(() => { load(); }, [load]);

  const run = async (call, done) => {
    setBusy(true);
    try {
      const response = await call();
      if (response && response.success === false) throw new Error(response.message);
      toast.success(response?.message || done);
      await load();
      return true;
    } catch (e) {
      toast.error(errMsg(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const approve = () => run(() => adminVendorService.approveVendor(vendorId), 'Vendor approved');
  const reject = () => {
    if (window.confirm('Reject this vendor registration?')) run(() => adminVendorService.rejectVendor(vendorId), 'Vendor rejected');
  };
  const approveKyc = () => run(() => adminVendorService.updateKycStatus(vendorId, 'verified'), 'KYC verified');
  const rejectKyc = () => {
    const reason = window.prompt('Please enter a reason for rejecting the KYC:');
    if (reason !== null) run(() => adminVendorService.updateKycStatus(vendorId, 'rejected', reason), 'KYC rejected');
  };
  const suspend = () => {
    const reason = window.prompt('Reason for suspending this vendor (required). The vendor loses access immediately.');
    if (reason === null) return;
    if (!reason.trim()) { toast.error('A reason is required to suspend a vendor'); return; }
    run(() => adminVendorService.suspendVendor(vendorId, reason.trim()), 'Vendor suspended');
  };
  const toggleLogin = () => run(
    () => adminVendorService.toggleStatus(vendorId, !selectedVendor.isActive),
    selectedVendor.isActive ? 'Login disabled' : 'Login enabled'
  );
  const remove = async () => {
    if (!window.confirm('Are you sure you want to delete this vendor? This action cannot be undone.')) return;
    if (await run(() => adminVendorService.deleteVendor(vendorId), 'Vendor deleted')) navigate('/admin/vendors/all', { replace: true });
  };

  const back = (
    <Button variant="ghost" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/admin/vendors/all'))}>
      <FiArrowLeft /> Back
    </Button>
  );

  if (error) return <div className="space-y-4">{back}<ErrorBox error={error} onRetry={load} /></div>;
  if (!selectedVendor) return <Loading />;

  const serviceLabels = selectedVendor.approvedServices?.length
    ? selectedVendor.approvedServices.map((s) => s.categoryName || s.categoryCode).filter(Boolean)
    : [selectedVendor.service].flat().filter(Boolean);
  const bank = selectedVendor.primaryBank || selectedVendor.bankDetails || null;
  const kycPending = selectedVendor.compliance?.kycStatus === 'pending' || selectedVendor.kycStatus === 'pending';
  const visibleTabs = TABS.filter(([key]) => key !== 'wallet' || hasAdminPermission('wallet.read'));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {back}
          <h2 className="text-lg font-extrabold text-gray-900">{selectedVendor.businessName || selectedVendor.name}</h2>
          {getStatusBadge(selectedVendor.approvalStatus)}
        </div>
        <div className="flex flex-wrap gap-2">
          {selectedVendor.approvalStatus === 'pending' && (<>
            <Button onClick={approve} disabled={busy}>Approve vendor</Button>
            <Button variant="danger" onClick={reject} disabled={busy}>Reject vendor</Button>
          </>)}
          {kycPending && (<>
            <Button onClick={approveKyc} disabled={busy}>Approve KYC</Button>
            <Button variant="danger" onClick={rejectKyc} disabled={busy}>Reject KYC</Button>
          </>)}
          <Button variant="ghost" onClick={toggleLogin} disabled={busy}>{selectedVendor.isActive ? 'Disable login' : 'Enable login'}</Button>
          {selectedVendor.approvalStatus === 'approved' && <Button variant="ghost" onClick={suspend} disabled={busy}>Suspend</Button>}
          <Button variant="danger" onClick={remove} disabled={busy}>Delete</Button>
        </div>
      </div>

      <div className="flex gap-2 border-b border-gray-200 pb-2">
        {visibleTabs.map(([key, label]) => (
          <button key={key} type="button" onClick={() => setParams(key === 'profile' ? {} : { tab: key }, { replace: true })}
            className={`px-3 py-1.5 rounded-lg text-sm font-semibold cursor-pointer ${tab === key ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>
            {label}
          </button>
        ))}
      </div>

      <Card>
        {tab === 'profile' && (
          <div className="space-y-6">
            <div>
              <SectionTitle>Business Profile</SectionTitle>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <DetailField label="Business Name">{display(selectedVendor.businessName)}</DetailField>
                <DetailField label="Owner Name">{display(selectedVendor.name)}</DetailField>
                <DetailField label="Email">
                  <span className="inline-flex items-center gap-1.5 flex-wrap">
                    <span>{display(selectedVendor.email)}</span>
                    {selectedVendor.googleId && (
                      <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-blue-50 text-blue-700 border border-blue-200">Google</span>
                    )}
                    {selectedVendor.appleId && (
                      <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-gray-100 text-gray-800 border border-gray-300">Apple</span>
                    )}
                  </span>
                </DetailField>
                <DetailField label="Phone">{display(selectedVendor.phone)}</DetailField>
                <DetailField label="GSTIN">{display(selectedVendor.gstin)}</DetailField>
                <DetailField label="PAN Number">{display(selectedVendor.pan?.number)}</DetailField>
                <DetailField label="Aadhaar">{display(selectedVendor.aadhar?.number)}</DetailField>
                <DetailField label="Incorporation">{display(selectedVendor.incorporationType)}</DetailField>
                <DetailField label="Company Code">{display(selectedVendor.uniqueCompanyCode)}</DetailField>
                <DetailField label="Vendor Type">{display(selectedVendor.vendorType || selectedVendor.businessType)}</DetailField>
                <DetailField label="Partner Mode">{display(selectedVendor.partnerMode)}</DetailField>
                <DetailField label="Models">{display(selectedVendor.vendorModels)}</DetailField>
                <DetailField label="Status">{getStatusBadge(selectedVendor.approvalStatus)}</DetailField>
                <DetailField label="Active">
                  <span className={`text-sm font-semibold ${selectedVendor.isActive ? 'text-green-600' : 'text-red-600'}`}>
                    {selectedVendor.isActive ? 'Active' : 'Inactive'}
                  </span>
                </DetailField>
                <DetailField label="Registered On">{formatDate(selectedVendor.createdAt)}</DetailField>
                <DetailField label="Approved On">{formatDate(selectedVendor.approvalDate)}</DetailField>
              </div>
            </div>

            <div>
              <SectionTitle>Address & Coverage</SectionTitle>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <DetailField label="Office Address">{formatAddress(selectedVendor.address)}</DetailField>
                <DetailField label="Working Cities">{display(selectedVendor.workingCities)}</DetailField>
                <DetailField label="Service Radius">{selectedVendor.serviceRadiusKm != null ? `${selectedVendor.serviceRadiusKm} km` : '—'}</DetailField>
                <DetailField label="Team Size">{display(selectedVendor.teamSize)}</DetailField>
                <DetailField label="Website">{display(selectedVendor.website)}</DetailField>
                <DetailField label="Description">{display(selectedVendor.companyDescription)}</DetailField>
              </div>
            </div>

            <div>
              <SectionTitle>Services</SectionTitle>
              {serviceLabels.length ? (
                <div className="flex flex-wrap gap-2">
                  {serviceLabels.map((label) => (
                    <span key={label} className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-100">
                      {label}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500">No services on file</p>
              )}
            </div>

            <div>
              <SectionTitle>Bank / Settlement</SectionTitle>
              {bank ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <DetailField label="Account Holder">{display(bank.accountHolderName || bank.accountName)}</DetailField>
                  <DetailField label="Account Number">{display(bank.accountNumberMasked || bank.accountNumber)}</DetailField>
                  <DetailField label="IFSC">{display(bank.ifsc || bank.ifscCode)}</DetailField>
                  <DetailField label="Bank Name">{display(bank.bankName)}</DetailField>
                  <DetailField label="UPI ID">{display(bank.upiId)}</DetailField>
                  <DetailField label="Verification">{display(bank.verificationStatus || bank.pennyDropStatus)}</DetailField>
                </div>
              ) : (
                <p className="text-sm text-gray-500">No bank details submitted</p>
              )}
            </div>

            <div>
              <SectionTitle>Compliance & Onboarding</SectionTitle>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <DetailField label="KYC Status">{display(selectedVendor.compliance?.kycStatus || selectedVendor.kycStatus)}</DetailField>
                <DetailField label="PAN Verified">{display(selectedVendor.compliance?.panVerified)}</DetailField>
                <DetailField label="GST Verified">{display(selectedVendor.compliance?.gstVerified)}</DetailField>
                <DetailField label="Onboarding">{display(selectedVendor.onboarding?.status)}</DetailField>
                <DetailField label="Operational Audit">{display(selectedVendor.operationalAuditStatus)}</DetailField>
                <DetailField label="Digital SLA">{display(selectedVendor.digitalSLAAccepted)}</DetailField>
                <DetailField label="Email Verified">{display(selectedVendor.isEmailVerified)}</DetailField>
                <DetailField label="Phone Verified">{display(selectedVendor.isPhoneVerified)}</DetailField>
              </div>
            </div>

            <div>
              <SectionTitle>Commission & Performance</SectionTitle>
              <VendorCommercials vendorId={selectedVendor.id || selectedVendor._id} />
            </div>

            {(selectedVendor.stats && (selectedVendor.stats.totalBookings > 0 || selectedVendor.stats.totalEarnings > 0)) && (
              <div>
                <SectionTitle>Performance Snapshot</SectionTitle>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-gray-100 p-3 bg-gray-50">
                    <p className="text-[10px] uppercase font-bold text-gray-400">Bookings</p>
                    <p className="text-lg font-bold text-gray-900">{selectedVendor.stats.totalBookings || 0}</p>
                  </div>
                  <div className="rounded-xl border border-gray-100 p-3 bg-gray-50">
                    <p className="text-[10px] uppercase font-bold text-gray-400">Completed</p>
                    <p className="text-lg font-bold text-gray-900">{selectedVendor.stats.completedBookings || 0}</p>
                  </div>
                  <div className="rounded-xl border border-gray-100 p-3 bg-gray-50">
                    <p className="text-[10px] uppercase font-bold text-gray-400">Earnings</p>
                    <p className="text-lg font-bold text-gray-900">₹{Number(selectedVendor.stats.totalEarnings || 0).toLocaleString('en-IN')}</p>
                  </div>
                  <div className="rounded-xl border border-gray-100 p-3 bg-gray-50">
                    <p className="text-[10px] uppercase font-bold text-gray-400">Revenue</p>
                    <p className="text-lg font-bold text-gray-900">₹{Number(selectedVendor.stats.totalRevenue || 0).toLocaleString('en-IN')}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
        {tab === 'documents' && (
            <div>
              <SectionTitle>Verification Documents</SectionTitle>
              {(selectedVendor.documents || []).length ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {selectedVendor.documents.map((doc) => (
                    <DocThumb
                      key={`${doc.source}-${doc.label}-${doc.fileUrl || doc.url}`}
                      label={doc.label}
                      url={doc.previewUrl || doc.fileUrl || doc.url}
                      number={doc.number}
                      status={doc.status}
                      onPreview={setDocPreview}
                    />
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500">No verification documents uploaded</p>
              )}
            </div>
        )}
        {tab === 'bookings' && <VendorBookingsTab vendorId={vendorId} />}
        {tab === 'wallet' && hasAdminPermission('wallet.read') && <VendorWalletTab vendorId={vendorId} />}
      </Card>

      <DocumentPreviewModal
        open={Boolean(docPreview?.url)}
        url={docPreview?.url}
        title={docPreview?.title || 'Document'}
        onClose={() => setDocPreview(null)}
      />
    </div>
  );
};

export default VendorDetail;
