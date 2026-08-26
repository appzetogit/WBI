import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { FiChevronRight, FiMoreHorizontal } from 'react-icons/fi';
import api from '../../../../../services/api';
import ServiceIconRenderer from '../../../components/common/ServiceIconRenderer';
import { getServiceImage } from '../../../../../utils/serviceImages';

// We rely on ServiceIconRenderer for all icons to maintain a consistent aesthetic

const OurServicesSection = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('one_time'); // Default to one_time

  // Fetch all categories and services in one go
  const { data, isLoading, error } = useQuery({
    queryKey: ['homeServices'],
    queryFn: async () => {
      const response = await api.get('/user/home/services');
      return response.data;
    },
    staleTime: 5 * 60 * 1000, // 5 minutes caching
  });

  if (isLoading) {
    return (
      <section className="py-4 px-4 bg-white">
        <div className="flex justify-between items-center mb-3">
          <div className="h-5 w-28 bg-gray-100 rounded animate-pulse" />
          <div className="h-5 w-20 bg-gray-100 rounded-full animate-pulse" />
        </div>
        <div className="flex gap-2 overflow-hidden mb-4">
          {[1, 2, 3, 4].map(i => <div key={i} className="h-8 w-24 bg-gray-100 rounded-xl animate-pulse flex-shrink-0" />)}
        </div>
        <div className="flex gap-3 overflow-hidden">
          {[1, 2, 3].map(i => <div key={i} className="h-32 w-28 bg-gray-100 rounded-2xl animate-pulse flex-shrink-0" />)}
        </div>
      </section>
    );
  }

  if (error || !data?.success) {
    return null; // Fail silently so it doesn't break home page
  }

  const { categories = [], services = {} } = data;

  const displayCategories = [...categories];
  const showMoreTab = true; 

  // Dynamically resolve the active tab if it's currently 'one_time' or not present in categories list
  const activeTabToUse = (activeTab === 'one_time' || !categories.some(c => c.id === activeTab)) && categories.length > 0
    ? categories[0].id
    : activeTab;

  const activeServices = services[activeTabToUse] || [];

  const handleServiceClick = (service) => {
    console.log('[SUB_SERVICE_CLICKED]', service);
    const slug = service.slug || service.serviceId;
    if (slug) {
      console.log('[NAVIGATING_TO_SERVICE]', slug);
      console.log('[SELECTED_SERVICE_ID]', service.serviceId);
      console.log('[SELECTED_SERVICE_SLUG]', service.slug);
      
      const serviceName = (service.name || service.title || '').trim().toLowerCase();
      const parentCategory = categories.find(c => c.id === service.categoryId);
      const isDigital = parentCategory && parentCategory.name && parentCategory.name.toLowerCase().includes('digital');

      // SMS dynamic forms (any Cxx-yy)
      const slugMatch = slug ? slug.match(/^(c\d{2}-\d{2})/i) : null;
      if (service.subCatCode || /^C\d{2}-\d{2}$/i.test(String(service.serviceId || service._id || '')) || slugMatch) {
        const code = service.subCatCode || (slugMatch ? slugMatch[1].toUpperCase() : (service.serviceId || service._id));
        navigate(`/user/service-request/${code}`);
        return;
      }

      // Legacy digital enquiry pages
      if (isDigital && serviceName === 'web development') {
        navigate('/user/web-development-enquiry');
        return;
      }
      if (isDigital && serviceName === 'app development') {
        navigate('/user/app-development-enquiry');
        return;
      }
      if (isDigital && serviceName === 'crm') {
        navigate('/user/crm-enquiry');
        return;
      }
      if (isDigital && serviceName === 'digital marketing') {
        navigate('/user/marketing-enquiry');
        return;
      }
      if (isDigital && (serviceName.includes('design') || serviceName.includes('ui/ux'))) {
        navigate('/user/design-enquiry');
        return;
      }
      
      // Generic catalog fallback
      navigate(`/user/service/${slug}`);
    }
  };

  return (
    <section className="py-4 bg-transparent relative z-10">
      <div className="px-4 flex items-center justify-between mb-4">
        <h2 className="text-xl font-bold text-black">Our Services</h2>
        <button 
          onClick={() => navigate('/user/services')}
          className="text-[11px] font-bold text-[#10AFA5] border border-[#10AFA5]/20 bg-[#E5F3F2] px-2.5 py-1 rounded-full active:scale-95 transition-transform"
        >
          View All Services
        </button>
      </div>

      {/* Tabs */}
      <div className="flex overflow-x-auto gap-2 pb-2 px-4 scroll-pl-4 scrollbar-hide snap-x mb-1">
        {displayCategories.map((category) => {
          const isActive = activeTabToUse === category.id;
          return (
            <button
              key={category.id}
              onClick={() => {
                console.log('[SERVICE_CATEGORY_CLICKED]', category);
                setActiveTab(category.id);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-bold whitespace-nowrap snap-start flex-shrink-0 transition-all ${
                isActive
                  ? 'border-[#10AFA5] text-[#10AFA5] bg-[#F8FCFC]'
                  : 'border-gray-200 text-gray-500 hover:bg-gray-50'
              }`}
            >
              <div className={`w-4 h-4 flex items-center justify-center rounded-md overflow-hidden ${isActive ? 'bg-[#E5F3F2] text-[#10AFA5]' : 'bg-gray-100 text-gray-400'}`}>
                <ServiceIconRenderer categoryName={category.name} className="w-3 h-3 object-cover" />
              </div>
              {category.name}
            </button>
          );
        })}
        {showMoreTab && (
          <button
            onClick={() => navigate('/user/services')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 text-gray-500 text-[11px] font-bold whitespace-nowrap snap-start flex-shrink-0 hover:bg-gray-50 transition-all`}
          >
            <div className="w-4 h-4 flex items-center justify-center rounded-md bg-gray-100 text-gray-400">
              <FiMoreHorizontal className="w-3 h-3" />
            </div>
            More
          </button>
        )}
      </div>

      {/* Service Cards */}
      <div className="flex overflow-x-auto gap-3 pb-4 px-4 scroll-pl-4 scrollbar-hide snap-x pt-2">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="flex gap-3 w-full"
          >
            {activeServices.length > 0 ? (
              activeServices.map((service, index) => {
                const isOneTime = service.type === 'one_time';
                return (
                  <div
                    key={service.serviceId}
                    onClick={() => handleServiceClick(service)}
                    className={`bg-white rounded-[16px] p-2.5 shadow-[0_2px_12px_rgba(0,0,0,0.04)] border border-gray-100 flex flex-col items-center justify-center min-w-[100px] max-w-[100px] snap-center flex-shrink-0 cursor-pointer hover:border-[#10AFA5]/30 hover:shadow-[0_4px_16px_rgba(16,175,165,0.08)] active:scale-[0.96] transition-all duration-200 ${isOneTime ? 'bg-gradient-to-b from-white to-[#F8FCFC]' : ''}`}
                  >
                    <div className={`w-14 h-14 mb-2 relative flex items-center justify-center shrink-0 rounded-2xl overflow-hidden shadow-sm ${isOneTime ? 'border border-[#10AFA5]/20 p-0.5 bg-white' : 'bg-[#F8FCFC] border border-gray-100 text-[#10AFA5]'}`}>
                      {isOneTime ? (
                        <div className="w-full h-full rounded-xl overflow-hidden">
                          <img src={getServiceImage(service.name)} className="w-full h-full object-cover transition-transform duration-300 hover:scale-110" alt={service.name} />
                        </div>
                      ) : (
                        <ServiceIconRenderer categoryName={service.name} className="w-6 h-6" />
                      )}
                    </div>
                    <h3 className="text-[10px] font-bold text-[#0F172A] text-center leading-[1.2] mb-1 line-clamp-2 min-h-[24px] flex items-center">
                      {service.name}
                    </h3>
                    <div className="flex items-center gap-1 text-[9px] font-bold text-gray-500 bg-gray-50 px-1.5 py-0.5 rounded-md">
                      <span className="text-[#F59E0B] flex items-center gap-0.5">⭐ {service.rating || '4.8'}</span>
                      <span className="text-gray-400 font-medium">({service.reviewCount || '230'})</span>
                    </div>
                  </div>
                )
              })
            ) : (
              <div className="w-full py-6 flex items-center justify-center text-xs text-gray-400 font-medium">
                No services available right now.
              </div>
            )}
            {activeServices.length > 0 && (
              <div
                onClick={() => navigate('/user/services')}
                className="bg-gray-50 rounded-[16px] p-2.5 shadow-sm border border-gray-100 flex flex-col items-center justify-center min-w-[100px] max-w-[100px] snap-center flex-shrink-0 cursor-pointer active:scale-[0.98] transition-transform hover:bg-gray-100"
              >
                <div className="w-10 h-10 rounded-full bg-white shadow-sm flex items-center justify-center mb-2 text-[#10AFA5] group-hover:scale-110 transition-transform">
                  <FiChevronRight className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold text-[#10AFA5] text-center">View All<br/>Services</span>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
};

export default OurServicesSection;
