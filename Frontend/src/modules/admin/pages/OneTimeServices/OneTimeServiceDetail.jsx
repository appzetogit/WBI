import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { FiArrowLeft, FiPlus, FiTrash2, FiEdit2 } from 'react-icons/fi';

const EMPTY_PACKAGE = { name: '', description: '', price: 0, estimatedDuration: '', warranty: '', isRequired: false, isActive: true, sortOrder: 0, brandIds: [], issueIds: [] };
const EMPTY_ISSUE = { title: '', brandIds: [], recommendedServices: [], allowMultiple: true, isActive: true };
import api from '../../../../services/api';
import toast from 'react-hot-toast';
import Select from '../../components/common/Select';

// Simple Tab Components
const BrandsTab = ({ serviceId }) => {
  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({ brandName: '', logo: '', isActive: true, sortOrder: 0 });

  useEffect(() => { fetchBrands(); }, [serviceId]);

  const fetchBrands = async () => {
    try {
      setLoading(true);
      const res = await api.get(`/admin/one-time-services/${serviceId}/brands`);
      if (res.data.success) setBrands(res.data.data);
    } catch (e) { toast.error('Failed to fetch brands'); } finally { setLoading(false); }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/admin/one-time-services/${serviceId}/brands`, { ...formData, serviceId });
      toast.success('Brand added');
      setIsModalOpen(false);
      setFormData({ brandName: '', logo: '', isActive: true, sortOrder: 0 });
      fetchBrands();
    } catch (e) { toast.error('Error adding brand'); }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Delete brand?')) {
      try {
        await api.delete(`/admin/one-time-services/brands/${id}`);
        toast.success('Brand deleted');
        fetchBrands();
      } catch (e) { toast.error('Error deleting brand'); }
    }
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg font-bold">Manage Brands</h2>
        <button onClick={() => setIsModalOpen(true)} className="bg-[#10AFA5] text-white px-3 py-1.5 rounded flex items-center gap-1 text-sm"><FiPlus /> Add Brand</button>
      </div>
      <div className="grid grid-cols-4 gap-4">
        {brands.map(b => (
          <div key={b._id} className="border p-4 rounded-xl flex flex-col items-center relative group">
            {b.logo ? <img fetchPriority="low" loading="lazy" src={b.logo} alt={b.brandName} className="h-12 object-contain mb-2" /> : <div className="h-12 mb-2 font-bold text-gray-400">No Logo</div>}
            <p className="font-semibold text-sm">{b.brandName}</p>
            <button onClick={() => handleDelete(b._id)} className="absolute top-2 right-2 text-red-500 opacity-0 group-hover:opacity-100 transition"><FiTrash2 /></button>
          </div>
        ))}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <form onSubmit={handleSubmit} className="bg-white p-6 rounded-xl w-96 space-y-4">
            <h3 className="font-bold text-lg">Add Brand</h3>
            <div><label className="block text-sm">Brand Name</label><input required className="border w-full p-2 rounded" value={formData.brandName} onChange={e=>setFormData({...formData, brandName: e.target.value})} /></div>
            <div><label className="block text-sm">Logo URL</label><input className="border w-full p-2 rounded" value={formData.logo} onChange={e=>setFormData({...formData, logo: e.target.value})} /></div>
            <div className="flex justify-end gap-2 pt-4">
              <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 border rounded">Cancel</button>
              <button type="submit" className="px-4 py-2 bg-[#10AFA5] text-white rounded">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

const IssuesTab = ({ serviceId }) => {
  const [issues, setIssues] = useState([]);
  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState(EMPTY_ISSUE);
  const [editingId, setEditingId] = useState(null);
  const [serviceNames, setServiceNames] = useState([]);

  useEffect(() => { 
    fetchIssues(); 
    api.get(`/admin/one-time-services/${serviceId}/service-items`)
      .then(r => setServiceNames(r.data.data || []))
      .catch(() => toast.error('Failed to fetch services'));
    api.get(`/admin/one-time-services/${serviceId}/brands`).then(r => setBrands(r.data.data || []));
  }, [serviceId]);

  const fetchIssues = async () => {
    try {
      setLoading(true);
      const res = await api.get(`/admin/one-time-services/${serviceId}/issues`);
      if (res.data.success) setIssues(res.data.data);
    } catch (e) { toast.error('Failed to fetch issues'); } finally { setLoading(false); }
  };

  const openModal = (issue) => {
    setEditingId(issue?._id || null);
    setFormData(issue ? {
      title: issue.title,
      brandIds: issue.brandIds.map(b => b._id),
      recommendedServices: issue.recommendedServices || [],
      allowMultiple: issue.allowMultiple,
      isActive: issue.isActive
    } : EMPTY_ISSUE);
    setIsModalOpen(true);
  };

  const toggleRecommended = (name) => {
    setFormData(prev => ({
      ...prev,
      recommendedServices: prev.recommendedServices.includes(name)
        ? prev.recommendedServices.filter(n => n !== name)
        : [...prev.recommendedServices, name]
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingId) {
        await api.put(`/admin/one-time-services/issues/${editingId}`, formData);
      } else {
        await api.post(`/admin/one-time-services/${serviceId}/issues`, { ...formData, serviceId });
      }
      toast.success(editingId ? 'Issue updated' : 'Issue added');
      setIsModalOpen(false);
      fetchIssues();
    } catch (e) { toast.error('Error saving issue'); }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Delete issue?')) {
      try {
        await api.delete(`/admin/one-time-services/issues/${id}`);
        toast.success('Issue deleted');
        fetchIssues();
      } catch (e) { toast.error('Error deleting issue'); }
    }
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg font-bold">Manage Issues</h2>
        <button onClick={() => openModal(null)} className="bg-[#10AFA5] text-white px-3 py-1.5 rounded flex items-center gap-1 text-sm"><FiPlus /> Add Issue</button>
      </div>
      <div className="space-y-2">
        {issues.map(i => (
          <div key={i._id} className="border p-3 rounded flex justify-between items-center">
            <div>
              <p className="font-semibold text-sm">{i.title}</p>
              <p className="text-xs text-gray-500">Brands: {i.brandIds.length > 0 ? i.brandIds.map(b=>b.brandName).join(', ') : 'All Brands'}</p>
              <p className="text-xs text-gray-500">Recommends: {i.recommendedServices?.length ? i.recommendedServices.join(', ') : 'Nothing (usual defaults)'}</p>
            </div>
            <div className="flex gap-3">
              <button onClick={() => openModal(i)} className="text-gray-500" aria-label="Edit issue"><FiEdit2 /></button>
              <button onClick={() => handleDelete(i._id)} className="text-red-500" aria-label="Delete issue"><FiTrash2 /></button>
            </div>
          </div>
        ))}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <form onSubmit={handleSubmit} className="bg-white p-6 rounded-xl w-96 space-y-4">
            <h3 className="font-bold text-lg">{editingId ? 'Edit Issue' : 'Add Issue'}</h3>
            <div><label className="block text-sm">Issue Title</label><input required className="border w-full p-2 rounded" value={formData.title} onChange={e=>setFormData({...formData, title: e.target.value})} /></div>
            <div>
              <label className="block text-sm">Target Brands (pick one or more)</label>
              <Select multiple className="border w-full p-2 rounded text-sm" value={formData.brandIds} onChange={e => {
                const selected = Array.from(e.target.selectedOptions, option => option.value);
                setFormData({...formData, brandIds: selected});
              }}>
                {brands.map(b => <option key={b._id} value={b._id}>{b.brandName}</option>)}
              </Select>
              <p className="text-[10px] text-gray-400 mt-1">Leave empty to apply to ALL brands</p>
            </div>
            <div>
              <p className="text-sm">Recommended Services</p>
              <div className="border rounded p-2 max-h-40 overflow-y-auto space-y-1">
                {/* Saved names that no longer exist stay listed so they can be unticked */}
                {[...new Set([...serviceNames, ...formData.recommendedServices])].map(name => (
                  <label key={name} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={formData.recommendedServices.includes(name)} onChange={() => toggleRecommended(name)} />
                    <span>{name}{!serviceNames.includes(name) && <span className="text-red-500"> (no longer offered)</span>}</span>
                  </label>
                ))}
                {serviceNames.length === 0 && <p className="text-xs text-gray-400">This service has no services or packages yet.</p>}
              </div>
              <p className="text-[10px] text-gray-400 mt-1">Preselected for the customer when they pick this issue</p>
            </div>
            <label className="flex items-center gap-2"><input type="checkbox" checked={formData.allowMultiple} onChange={e=>setFormData({...formData, allowMultiple: e.target.checked})} /> <span className="text-sm">Allow Multiple Selection</span></label>
            <div className="flex justify-end gap-2 pt-4">
              <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 border rounded">Cancel</button>
              <button type="submit" className="px-4 py-2 bg-[#10AFA5] text-white rounded">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

const PackagesTab = ({ serviceId }) => {
  const [packages, setPackages] = useState([]);
  const [issues, setIssues] = useState([]);
  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState(EMPTY_PACKAGE);
  const [editingId, setEditingId] = useState(null);

  useEffect(() => { 
    fetchPackages(); 
    api.get(`/admin/one-time-services/${serviceId}/brands`).then(r => setBrands(r.data.data || []));
    api.get(`/admin/one-time-services/${serviceId}/issues`).then(r => setIssues(r.data.data || []));
  }, [serviceId]);

  const fetchPackages = async () => {
    try {
      setLoading(true);
      const res = await api.get(`/admin/one-time-services/${serviceId}/packages`);
      if (res.data.success) setPackages(res.data.data);
    } catch (e) { toast.error('Failed to fetch packages'); } finally { setLoading(false); }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingId) {
        await api.put(`/admin/one-time-services/packages/${editingId}`, formData);
      } else {
        await api.post(`/admin/one-time-services/${serviceId}/packages`, { ...formData, serviceId });
      }
      toast.success(editingId ? 'Package updated' : 'Package added');
      setIsModalOpen(false);
      setEditingId(null);
      setFormData(EMPTY_PACKAGE);
      fetchPackages();
    } catch (e) { toast.error(e.response?.data?.error || 'Error saving package'); }
  };

  const openModal = (p) => {
    setEditingId(p?._id || null);
    setFormData(p ? {
      name: p.name,
      description: p.description || '',
      price: p.price,
      estimatedDuration: p.estimatedDuration || '',
      warranty: p.warranty || '',
      isRequired: Boolean(p.isRequired),
      isActive: p.isActive !== false,
      sortOrder: p.sortOrder || 0,
      brandIds: (p.brandIds || []).map(b => b._id),
      issueIds: (p.issueIds || []).map(i => i._id)
    } : EMPTY_PACKAGE);
    setIsModalOpen(true);
  };

  const handleDelete = async (id) => {
    if (window.confirm('Delete package?')) {
      try {
        const res = await api.delete(`/admin/one-time-services/packages/${id}`);
        toast.success(res.data.deactivated ? 'Package is used by open bookings, so it was deactivated instead' : 'Package deleted');
        fetchPackages();
      } catch (e) { toast.error('Error deleting package'); }
    }
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg font-bold">Manage Packages</h2>
        <button onClick={() => openModal()} className="bg-[#10AFA5] text-white px-3 py-1.5 rounded flex items-center gap-1 text-sm"><FiPlus /> Add Package</button>
      </div>
      <div className="space-y-3">
        {packages.map(p => (
          <div key={p._id} className="border p-4 rounded-xl relative">
            <h3 className="font-bold">{p.name} <span className="text-[#10AFA5] ml-2">₹{p.price}</span> {p.isRequired && <span className="bg-orange-100 text-orange-600 text-[10px] px-2 py-0.5 rounded ml-2">REQUIRED</span>}{p.isActive === false && <span className="bg-gray-200 text-gray-600 text-[10px] px-2 py-0.5 rounded ml-2">INACTIVE</span>}</h3>
            <p className="text-sm text-gray-600 my-1">{p.description}</p>
            <p className="text-xs text-gray-400">Brands: {p.brandIds.length ? p.brandIds.map(b=>b.brandName).join(', ') : 'All'} | Issues: {p.issueIds.length ? p.issueIds.map(i=>i.title).join(', ') : 'All'}</p>
            <p className="text-xs text-gray-400">Duration: {p.estimatedDuration || '-'} | Warranty: {p.warranty || '-'} | Order: {p.sortOrder || 0}</p>
            <div className="absolute top-4 right-4 flex gap-3">
              <button onClick={() => openModal(p)} className="text-gray-500"><FiEdit2 /></button>
              <button onClick={() => handleDelete(p._id)} className="text-red-500"><FiTrash2 /></button>
            </div>
          </div>
        ))}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 py-10">
          <form onSubmit={handleSubmit} className="bg-white p-6 rounded-xl w-full max-w-lg space-y-3 max-h-full overflow-y-auto">
            <h3 className="font-bold text-lg">{editingId ? 'Edit Package' : 'Add Package'}</h3>
            <div><label className="block text-xs">Name</label><input required className="border w-full p-2 rounded text-sm" value={formData.name} onChange={e=>setFormData({...formData, name: e.target.value})} /></div>
            <div><label className="block text-xs">Description</label><textarea className="border w-full p-2 rounded text-sm" value={formData.description} onChange={e=>setFormData({...formData, description: e.target.value})} /></div>
            <div className="flex gap-2">
              <div className="flex-1"><label className="block text-xs">Price (₹)</label><input type="number" required className="border w-full p-2 rounded text-sm" value={formData.price} onChange={e=>setFormData({...formData, price: Number(e.target.value)})} /></div>
              <div className="flex-1"><label className="block text-xs">Duration (e.g. 45 mins)</label><input className="border w-full p-2 rounded text-sm" value={formData.estimatedDuration} onChange={e=>setFormData({...formData, estimatedDuration: e.target.value})} /></div>
            </div>
            <div className="flex gap-2">
              <div className="flex-1"><label className="block text-xs">Warranty (e.g. 30 days)</label><input className="border w-full p-2 rounded text-sm" value={formData.warranty} onChange={e=>setFormData({...formData, warranty: e.target.value})} /></div>
              <div className="flex-1"><label className="block text-xs">Sort order</label><input type="number" className="border w-full p-2 rounded text-sm" value={formData.sortOrder} onChange={e=>setFormData({...formData, sortOrder: Number(e.target.value)})} /></div>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs">Target Brands</label>
                <Select multiple className="border w-full p-2 rounded text-xs h-24" value={formData.brandIds} onChange={e => {
                  const selected = Array.from(e.target.selectedOptions, option => option.value);
                  setFormData({...formData, brandIds: selected});
                }}>
                  {brands.map(b => <option key={b._id} value={b._id}>{b.brandName}</option>)}
                </Select>
              </div>
              <div>
                <label className="block text-xs">Target Issues</label>
                <Select multiple className="border w-full p-2 rounded text-xs h-24" value={formData.issueIds} onChange={e => {
                  const selected = Array.from(e.target.selectedOptions, option => option.value);
                  setFormData({...formData, issueIds: selected});
                }}>
                  {issues.map(i => <option key={i._id} value={i._id}>{i.title}</option>)}
                </Select>
              </div>
            </div>
            
            <label className="flex items-center gap-2"><input type="checkbox" checked={formData.isRequired} onChange={e=>setFormData({...formData, isRequired: e.target.checked})} /> <span className="text-sm">Required (Automatically added to cart)</span></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={formData.isActive} onChange={e=>setFormData({...formData, isActive: e.target.checked})} /> <span className="text-sm">Active (shown to customers)</span></label>
            <div className="flex justify-end gap-2 pt-4">
              <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 border rounded">Cancel</button>
              <button type="submit" className="px-4 py-2 bg-[#10AFA5] text-white rounded">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};


// Per-service charges. Blank = use the global value from Settings.
const PRICING_FIELDS = [
  ['visitCharge', 'Visit charge (₹)'],
  ['platformFee', 'Platform fee (₹)'],
  ['gstPercent', 'GST (%)'],
  ['discount', 'Discount (₹)']
];

const PricingTab = ({ serviceId }) => {
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get(`/admin/one-time-services/${serviceId}/pricing-rule`)
      .then(r => {
        const rule = r.data.data || {};
        setForm(Object.fromEntries(PRICING_FIELDS.map(([k]) => [k, rule[k] ?? ''])));
      })
      .catch(() => toast.error('Failed to fetch pricing'));
  }, [serviceId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const body = Object.fromEntries(PRICING_FIELDS.map(([k]) => [k, form[k] === '' || form[k] == null ? null : Number(form[k])]));
      if (body.discount === null) body.discount = 0;
      await api.put(`/admin/one-time-services/${serviceId}/pricing-rule`, body);
      toast.success('Pricing saved');
    } catch (e) { toast.error(e.response?.data?.error || 'Error saving pricing'); } finally { setSaving(false); }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-md space-y-3">
      <h2 className="text-lg font-bold">Service Charges</h2>
      <p className="text-xs text-gray-500">Leave a field blank to use the global value from Settings. These are what customers see and pay.</p>
      {PRICING_FIELDS.map(([key, label]) => (
        <div key={key}>
          <label className="block text-xs">{label}</label>
          <input type="number" min="0" className="border w-full p-2 rounded text-sm" placeholder="Use global" value={form[key] ?? ''} onChange={e => setForm({ ...form, [key]: e.target.value })} />
        </div>
      ))}
      <button type="submit" disabled={saving} className="px-4 py-2 bg-[#10AFA5] text-white rounded">Save</button>
    </form>
  );
};

const OneTimeServiceDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('brands');

  return (
    <div className="p-6">
      <button onClick={() => navigate('/admin/one-time-services')} className="flex items-center gap-2 text-gray-500 hover:text-gray-800 mb-4">
        <FiArrowLeft /> Back to Services
      </button>
      
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden min-h-[60vh]">
        {/* Tabs */}
        <div className="flex border-b">
          {['brands', 'issues', 'packages', 'pricing'].map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 py-4 text-center font-bold capitalize transition-colors ${activeTab === tab ? 'border-b-2 border-[#10AFA5] text-[#10AFA5] bg-[#F1FAF9]' : 'text-gray-500 hover:bg-gray-50'}`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="p-6">
          {activeTab === 'brands' && <BrandsTab serviceId={id} />}
          {activeTab === 'issues' && <IssuesTab serviceId={id} />}
          {activeTab === 'packages' && <PackagesTab serviceId={id} />}
          {activeTab === 'pricing' && <PricingTab serviceId={id} />}
        </div>
      </div>
    </div>
  );
};

export default OneTimeServiceDetail;
