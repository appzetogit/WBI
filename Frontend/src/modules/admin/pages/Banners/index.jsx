import React, { useState, useEffect } from 'react';
import { FiPlus, FiEdit2, FiTrash2, FiImage, FiUploadCloud } from 'react-icons/fi';
import api from '../../../../services/api';
import LinkPicker from '../../components/common/LinkPicker';
import useLinkTargets from '../../hooks/useLinkTargets';
import toast from 'react-hot-toast';
import Select from '../../components/common/Select';
import Pagination from '../../components/common/Pagination';
import { Page, Card, Badge, Button, Tabs, Loading, Empty } from '../ControlCenter/ui';

const PAGE_SIZE = 12;
const TYPES = [['home_banner', 'Home hero'], ['offer_banner', 'Offer slider'], ['promo_banner', 'Promo'], ['footer_banner', 'Footer']];
const TYPE_NAMES = Object.fromEntries(TYPES);
const Banners = () => {
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentBanner, setCurrentBanner] = useState(null);
  const [pendingFile, setPendingFile] = useState(null);
  const [type, setType] = useState('all');
  const [page, setPage] = useState(1);
  const [formData, setFormData] = useState({
    title: '',
    subtitle: '',
    description: '',
    badge: '',
    imageUrl: '',
    mobileImageUrl: '',
    ctaText: 'Book Now',
    redirectType: 'none',
    redirectValue: '',
    bannerType: 'home_banner',
    isActive: true,
    sortOrder: 0
  });

  const links = useLinkTargets([formData.redirectValue, ...banners.map((b) => b.redirectValue)]);

  useEffect(() => {
    fetchBanners();
  }, []);

  const fetchBanners = async () => {
    try {
      setLoading(true);
      const res = await api.get('/admin/banners');
      if (res.data.success) {
        setBanners(res.data.data);
      }
    } catch (error) {
      toast.error('Failed to fetch banners');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.imageUrl) {
      toast.error('Add a banner image first');
      return;
    }
    if (formData.redirectType !== 'none' && !String(formData.redirectValue).trim()) {
      toast.error('Choose where the banner should lead, or pick No Redirect');
      return;
    }
    
    // Close modal instantly for fast UI
    setIsModalOpen(false);
    
    // Optimistic UI update
    const optimisticBanner = { ...formData, _id: Date.now().toString() };
    if (!currentBanner) {
      setBanners(prev => [optimisticBanner, ...prev]);
    } else {
      setBanners(prev => prev.map(b => b._id === currentBanner._id ? optimisticBanner : b));
    }

    try {
      let finalImageUrl = formData.imageUrl;
      
      // Upload image to Cloudinary ONLY when submitting
      if (pendingFile) {
        toast.loading('Uploading image & saving...', { id: 'banner-action' });
        const uploadFormData = new FormData();
        uploadFormData.append('file', pendingFile);
        
        const res = await api.post('/admin/upload', uploadFormData, {
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 60000 // 60 seconds timeout for image uploads
        });
        
        if (res.data.success) {
          finalImageUrl = res.data.imageUrl || res.data.url;
        } else {
          throw new Error('Image upload failed');
        }
      } else {
        toast.loading('Saving banner...', { id: 'banner-action' });
      }
      
      const payload = { ...formData, imageUrl: finalImageUrl };
      
      if (currentBanner) {
        await api.put(`/admin/banners/${currentBanner._id}`, payload, { timeout: 30000 });
        toast.success('Banner updated successfully', { id: 'banner-action' });
      } else {
        await api.post('/admin/banners', payload, { timeout: 30000 });
        toast.success('Banner created successfully', { id: 'banner-action' });
      }
      
      setPendingFile(null);
      fetchBanners(); // Fetch real data to replace optimistic IDs
    } catch (error) {
      console.error('Error saving banner:', error);
      const errorMsg = error.response?.data?.message || error.response?.data?.error || error.message || 'Operation failed';
      toast.error(errorMsg, { id: 'banner-action' });
      fetchBanners(); // Revert on failure
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this banner?')) {
      const previousBanners = [...banners];
      // Optimistic delete for instant UI feedback
      setBanners(prev => prev.filter(b => b._id !== id));
      
      try {
        await api.delete(`/admin/banners/${id}`);
        toast.success('Banner deleted');
      } catch (error) {
        setBanners(previousBanners); // Revert on failure
        toast.error('Failed to delete banner');
      }
    }
  };

  const handleImageUpload = async (e, field) => {
    const file = e.target.files[0];
    if (!file) return;

    // Instant local preview for fast UI response
    const previewUrl = URL.createObjectURL(file);
    setFormData(prev => ({ ...prev, [field]: previewUrl }));
    setPendingFile(file); // Store file to upload later during submit
  };

  const openModal = (banner = null) => {
    setPendingFile(null);
    if (banner) {
      setCurrentBanner(banner);
      setFormData({
        title: banner.title || '',
        subtitle: banner.subtitle || '',
        description: banner.description || '',
        badge: banner.badge || '',
        imageUrl: banner.imageUrl || '',
        mobileImageUrl: banner.mobileImageUrl || '',
        ctaText: banner.ctaText || 'Book Now',
        redirectType: banner.redirectType || 'none',
        redirectValue: banner.redirectValue || '',
        bannerType: banner.bannerType || 'home_banner',
        isActive: banner.isActive !== undefined ? banner.isActive : true,
        sortOrder: banner.sortOrder || 0
      });
    } else {
      setCurrentBanner(null);
      setFormData({
        title: '',
        subtitle: '',
        description: '',
        badge: '',
        imageUrl: '',
        mobileImageUrl: '',
        ctaText: 'Book Now',
        redirectType: 'none',
        redirectValue: '',
        bannerType: 'home_banner',
        isActive: true,
        sortOrder: 0
      });
    }
    setIsModalOpen(true);
  };

  const count = (key) => (key === 'all' ? banners.length : banners.filter((b) => b.bannerType === key).length);
  const shown = banners.filter((b) => type === 'all' || b.bannerType === type);
  const pages = Math.ceil(shown.length / PAGE_SIZE);
  const current = Math.min(page, Math.max(pages, 1));

  return (
    <Page>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          items={[['all', 'All'], ...TYPES.map(([key, label]) => [key, label])].map(([key, label]) => [key, label, loading ? undefined : count(key)])}
          value={type}
          onChange={(key) => { setType(key); setPage(1); }}
        />
        <Button onClick={() => openModal()}><FiPlus /> Add banner</Button>
      </div>

      {loading ? <Card><Loading /></Card> : !shown.length ? (
        <Card><Empty>No banners here yet.</Empty></Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map((banner) => (
            <div key={banner._id} className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
              <button type="button" onClick={() => openModal(banner)} className="block w-full aspect-[21/10] bg-gray-50" aria-label="Edit banner">
                {banner.imageUrl ? (
                  <img loading="lazy" src={banner.imageUrl} alt={banner.title || ''} className={`w-full h-full object-contain ${banner.isActive ? '' : 'opacity-40'}`} />
                ) : (
                  <FiImage size={28} className="mx-auto text-gray-300" />
                )}
              </button>
              <p className={`px-3 pt-2 border-t border-gray-100 text-xs truncate ${links.describe(banner).broken ? 'text-red-600 font-semibold' : 'text-gray-500'}`} title={links.describe(banner).text}>
                {links.describe(banner).text}
              </p>
              <p className="px-3 pt-1 text-xs text-gray-400">{banner.taps || 0} taps · {banner.bookings || 0} bookings</p>
              <div className="flex flex-wrap items-center justify-between gap-2 p-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="blue">{TYPE_NAMES[banner.bannerType] || banner.bannerType}</Badge>
                  <Badge tone={banner.isActive ? 'green' : 'gray'}>{banner.isActive ? 'Active' : 'Inactive'}</Badge>
                </div>
                <div className="flex gap-1.5">
                  <Button variant="ghost" onClick={() => openModal(banner)}><FiEdit2 /> Edit</Button>
                  <Button variant="ghost" className="!text-red-600" onClick={() => handleDelete(banner._id)}><FiTrash2 /> Delete</Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {pages > 1 && (
        <Pagination page={current} totalPages={pages} totalItems={shown.length} limit={PAGE_SIZE} onPageChange={setPage} label="banners" activeClass="bg-[#10AFA5] text-white" />
      )}

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center sticky top-0 bg-white">
              <h2 className="text-xl font-bold text-gray-800">
                {currentBanner ? 'Edit Banner' : 'Add New Banner'}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                ✕
              </button>
            </div>
            
            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Banner Type</label>
                  <Select
                    value={formData.bannerType}
                    onChange={(e) => setFormData({...formData, bannerType: e.target.value})}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  >
                    <option value="home_banner">Home Hero Banner</option>
                    <option value="offer_banner">Offer Banner (Slider)</option>
                    <option value="promo_banner">Promo Banner (Instant Booking)</option>
                    <option value="footer_banner">Footer Banner (Bottom Banner)</option>
                  </Select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                  <Select
                    value={formData.isActive}
                    onChange={(e) => setFormData({...formData, isActive: e.target.value === 'true'})}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  >
                    <option value="true">Active</option>
                    <option value="false">Inactive</option>
                  </Select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Banner Image (Required)</label>
                <div className="relative border-2 border-dashed border-gray-300 rounded-xl hover:border-[#10AFA5] hover:bg-[#F8FCFC] transition-all overflow-hidden group cursor-pointer bg-gray-50 flex flex-col items-center justify-center aspect-[21/10] w-full max-w-[500px] mx-auto h-auto shadow-inner">
                  {formData.imageUrl ? (
                    <>
                      <img fetchPriority="low" loading="lazy" 
                        src={formData.imageUrl} 
                        alt="Preview" 
                        className="absolute inset-0 w-full h-full object-fill" 
                      />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all">
                        <span className="text-white font-medium flex items-center gap-2 bg-black/50 px-4 py-2 rounded-lg">
                          <FiUploadCloud size={20} /> Replace Image
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="text-center p-6 pointer-events-none">
                      <FiUploadCloud size={32} className="mx-auto text-gray-400 mb-3 group-hover:text-[#10AFA5] transition-colors" />
                      <p className="text-sm font-medium text-gray-700">Click or drag image to upload</p>
                      <p className="text-xs text-gray-500 mt-1">
                        {formData.bannerType === 'footer_banner' 
                          ? 'Recommended size: 1200x300px (Wide Landscape)' 
                          : 'Recommended size: 1050x500px (Aspect Ratio 21:10)'}
                      </p>
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageUpload(e, 'imageUrl')}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </div>
              </div>

              <LinkPicker
                value={formData}
                onChange={(link) => setFormData({ ...formData, ...link })}
                links={links}
              />

                <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 text-gray-600 font-medium hover:bg-gray-50 rounded-lg transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2 bg-[#10AFA5] text-white font-medium rounded-lg hover:bg-[#0E9B92] transition-colors shadow-sm"
                  >
                    {currentBanner ? 'Update Banner' : 'Create Banner'}
                  </button>
                </div>
            </form>
          </div>
        </div>
      )}
    </Page>
  );
};

export default Banners;
