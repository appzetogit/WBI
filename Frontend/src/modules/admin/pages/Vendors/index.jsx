import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useLocation } from 'react-router-dom';

import AllVendors from './AllVendors';
import VendorDetail from './VendorDetail';
import VendorBookings from './VendorBookings';
import VendorAnalytics from './VendorAnalytics';
import VendorPayments from './VendorPayments';
import VendorLedger from './VendorLedger';
import SettlementManagement from '../Settlements';
import VendorServicesPage from '../UserCategories/pages/VendorServicesPage';
import VendorPartsPage from '../UserCategories/pages/VendorPartsPage';
import ProjectTemplates from '../ProjectTemplates';
import AssignmentConfig from '../AssignmentConfig';
import ServiceManagement from '../ServiceManagement';
import FormBuilder from '../FormBuilder';
import VendorSupport from './VendorSupport';
import VendorSettings from './VendorSettings';
import GstVerificationsAdmin from '../GstVerifications';
import CinVerificationsAdmin from '../CinVerifications';
import CgpeSuiteAdmin from '../CgpeSuite';

const Vendors = () => {
  const location = useLocation();

  return (
    <div className="space-y-4">

      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
      >
        <Routes>
          <Route path="/" element={<Navigate to="all" replace />} />
          <Route path="all" element={<AllVendors />} />
          <Route path=":vendorId" element={<VendorDetail />} />
          <Route path="bookings" element={<VendorBookings />} />
          <Route path="analytics" element={<VendorAnalytics />} />
          <Route path="payments" element={<VendorPayments />} />
          <Route path="support" element={<VendorSupport />} />
          <Route path="settings-module" element={<VendorSettings />} />
          <Route path="settlements/vendor/:vendorId" element={<VendorLedger />} />
          <Route path="settlements/*" element={<SettlementManagement />} />
          <Route path="service-management" element={<ServiceManagement />} />
          <Route path="services-catalog" element={<VendorServicesPage />} />
          <Route path="parts-catalog" element={<VendorPartsPage />} />
          <Route path="project-templates/*" element={<ProjectTemplates />} />
          <Route path="assignment-engine" element={<AssignmentConfig />} />
          <Route path="form-builder" element={<FormBuilder />} />
          <Route path="gst-verifications" element={<GstVerificationsAdmin />} />
          <Route path="cin-verifications" element={<CinVerificationsAdmin />} />
          <Route path="cgpe-suite" element={<CgpeSuiteAdmin />} />
        </Routes>
      </motion.div>
    </div>
  );
};

export default Vendors;
