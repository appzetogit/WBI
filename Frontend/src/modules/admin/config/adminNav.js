/**
 * Admin sidebar structure.
 *
 * Each section is either a single link (`to`) or a list of `items`.
 *   group    - label shown above a run of sections
 *   perm     - permission needed to see the link
 *   match    - extra path prefix that should also highlight the link
 *   keywords - extra words the sidebar search should find it by
 *   heading  - sub-heading shown above this item and the ones after it
 *   badges   - keys into the sidebar's pending counts
 */
const item = (label, to, perm, extra = {}) => ({ label, to, perm, ...extra });

export const ADMIN_NAV = [
  { group: 'Overview', title: 'Dashboard', to: '/admin/dashboard', perm: 'dashboard.read' },
  {
    group: 'Overview',
    title: 'Reports & Analytics',
    items: [
      item('Revenue Report', '/admin/reports/revenue', 'reports.read', { heading: 'Reports' }),
      item('Booking Report', '/admin/reports/bookings', 'reports.read'),
      item('Payment Report', '/admin/payments/reports', 'reports.read'),
      item('Finance & B2B Reports', '/admin/control-center/reports', 'reports.read'),
      item('User Analytics', '/admin/users/analytics', 'users.read', { heading: 'Analytics' }),
      item('Vendor Analytics', '/admin/vendors/analytics', 'vendors.read'),
      item('Worker Analytics', '/admin/workers/analytics', 'workforce.read'),
      item('Engineer Analytics', '/admin/engineers/analytics', 'workforce.read'),
    ],
  },
  {
    group: 'Operations',
    title: 'Bookings',
    items: [
      item('All Bookings', '/admin/bookings', 'jobs.read', { badges: [['bookings', 'red', 'pending bookings']], keywords: 'orders' }),
      item('All Jobs', '/admin/control-center/jobs', 'jobs.read'),
      item('User Bookings', '/admin/users/bookings', 'users.read', { keywords: 'customer orders' }),
      item('Vendor Bookings', '/admin/vendors/bookings', 'vendors.read'),
      item('Worker Jobs', '/admin/workers/jobs', 'workforce.read'),
      item('Engineer Jobs', '/admin/engineers/jobs', 'workforce.read'),
      item('Booking Notifications', '/admin/bookings/notifications', 'jobs.read', { keywords: 'alerts' }),
    ],
  },
  { group: 'Operations', title: 'Live Tracking', to: '/admin/bookings/tracking', perm: 'jobs.read', keywords: 'live map' },
  { group: 'Operations', title: 'Disputes', to: '/admin/control-center/disputes', perm: 'disputes.read', badges: [['disputes', 'red', 'open disputes']], keywords: 'complaints' },
  { group: 'Operations', title: 'One-Time Services', to: '/admin/one-time-services', perm: 'services.read' },
  { group: 'Operations', title: 'Scrap Items', to: '/admin/scrap', perm: 'content.read', badges: [['scraps', 'red', 'pending scrap requests']] },
  {
    group: 'Operations',
    title: 'Enquiries',
    items: [
      item('Web Development', '/admin/web-enquiries', 'content.read', { heading: 'Digital' }),
      item('App Development', '/admin/app-enquiries', 'content.read'),
      item('CRM', '/admin/crm-enquiries', 'content.read'),
      item('Digital Marketing', '/admin/marketing-enquiries', 'content.read'),
      item('UI/UX Design', '/admin/design-enquiries', 'content.read'),

      item('Installation & Dismantle', '/admin/security-solutions/installation', 'content.read', { heading: 'Security' }),
      item('Preventive Maintenance', '/admin/security-solutions/maintenance', 'content.read'),
      item('Breakdown Calls', '/admin/security-solutions/breakdown', 'content.read'),
      item('Site Testing', '/admin/security-solutions/testing', 'content.read'),
      item('Panel Installation', '/admin/security-solutions/panel-installation', 'content.read'),
      item('Automated Power Monitoring', '/admin/security-solutions/monitoring', 'content.read'),

      item('ATM Service', '/admin/banking-solutions/atm-service', 'content.read', { heading: 'Banking' }),
      item('ATM Cassette Service', '/admin/banking-solutions/atm-cassette-service', 'content.read'),
      item('Passbook Printer Service', '/admin/banking-solutions/passbook-printer-service', 'content.read'),
      item('CDM Service', '/admin/banking-solutions/cdm-service', 'content.read', { keywords: 'cash deposit machine' }),
      item('POS Service', '/admin/banking-solutions/pos-service', 'content.read'),
      item('VSAT Service', '/admin/banking-solutions/vsat-service', 'content.read'),
      item('Barcode Reader Service', '/admin/banking-solutions/barcode-reader-service', 'content.read'),

      item('Diesel Generator Service', '/admin/energy-solutions/dg-services', 'content.read', { heading: 'Energy', keywords: 'dg' }),
      item('Battery Service', '/admin/energy-solutions/battery-services', 'content.read'),
      item('UPS Battery Service', '/admin/energy-solutions/ups-battery-services', 'content.read'),
      item('EV Service', '/admin/energy-solutions/ev-services', 'content.read', { keywords: 'electric vehicle' }),
      item('AC Power System Service', '/admin/energy-solutions/ac-power-services', 'content.read'),
      item('DC Power System Service', '/admin/energy-solutions/dc-power-services', 'content.read'),
      item('Power System Testing', '/admin/energy-solutions/power-testing-services', 'content.read'),

      item('Medical Equipment Services', '/admin/healthcare-solutions/medical-equipment', 'content.read', { heading: 'Healthcare' }),
      item('Quality Control Test', '/admin/healthcare-solutions/qc-test', 'content.read', { keywords: 'qc' }),
      item('Electrical Safety Test', '/admin/healthcare-solutions/safety-test', 'content.read'),
      item('Preventive Maintenance', '/admin/healthcare-solutions/preventive-maintenance', 'content.read'),
      item('Annual Maintenance Contract (AMC)', '/admin/healthcare-solutions/amc', 'content.read'),
    ],
  },
  { group: 'People', title: 'Customers', to: '/admin/users/all', perm: 'users.read', match: '/admin/users', keywords: 'customers' },
  {
    group: 'People',
    title: 'Vendors',
    items: [
      item('All Vendors', '/admin/vendors/all', 'vendors.read', { match: '/admin/vendors', badges: [['vendors', 'red', 'vendors awaiting approval']] }),
      item('GST Verifications', '/admin/vendors/gst-verifications', 'vendors.read'),
      item('CIN Verifications', '/admin/vendors/cin-verifications', 'vendors.read'),
      item('CGPE Suite', '/admin/vendors/cgpe-suite', 'vendors.read', { keywords: 'upi location' }),
      item('Vendor Support', '/admin/vendors/support', 'vendors.read', { keywords: 'tickets' }),
      item('Vendor Settings', '/admin/vendors/settings-module', 'vendors.read'),
    ],
  },
  {
    group: 'People',
    title: 'Workers',
    items: [
      item('All Workers', '/admin/workers/all', 'workforce.read', { match: '/admin/workers', badges: [['workers', 'red', 'workers awaiting approval']] }),
      item('Worker Documents', '/admin/workers/verifications', 'workforce.read', { keywords: 'verification kyc' }),
    ],
  },
  {
    group: 'People',
    title: 'Engineers',
    items: [
      item('All Engineers', '/admin/engineers/all', 'workforce.read', { match: '/admin/engineers', badges: [['engineers', 'red', 'engineers awaiting approval']] }),
      item('Engineer Documents', '/admin/engineers/verifications', 'workforce.read', { keywords: 'verification kyc' }),
      item('Coupons & Offers', '/admin/engineers/coupons', 'workforce.read'),
    ],
  },
  {
    group: 'People',
    title: 'B2B',
    items: [
      item('Company Approvals', '/admin/b2b/companies', 'b2b.read', { badges: [['b2b', 'red', 'companies awaiting approval']] }),
      item('Unassigned Jobs Queue', '/admin/b2b/unassigned', 'b2b.read'),
      item('Contracts', '/admin/b2b/contracts', 'b2b.read'),
      item('Pricing', '/admin/b2b/pricing', 'b2b.read'),
      item('Corporate Wallets', '/admin/b2b/wallets', 'b2b.read'),
      item('Transactions', '/admin/b2b/transactions', 'b2b.read'),
      item('Invoices', '/admin/b2b/invoices', 'b2b.read'),
      item('B2B Reports', '/admin/b2b/reports', 'b2b.read'),
      item('Support Tickets', '/admin/b2b/support', 'b2b.read'),
      item('B2B Settings', '/admin/b2b/settings', 'b2b.read'),
    ],
  },
  {
    group: 'Finance',
    title: 'Payments',
    items: [
      item('Payment Overview', '/admin/payments/overview', 'payments.read'),
      item('User Payments', '/admin/payments/users', 'payments.read', { keywords: 'customer transactions' }),
      item('Vendor Payments', '/admin/vendors/payments', 'vendors.read'),
      item('Worker Payments', '/admin/workers/payments', 'workforce.read'),
      item('Engineer Payments', '/admin/engineers/payments', 'workforce.read'),
      item('Payments to Vendors', '/admin/payments/vendors', 'payments.read'),
      item('Payments to Workers', '/admin/payments/workers', 'payments.read'),
      item('Admin Revenue', '/admin/payments/revenue', 'payments.read', { keywords: 'commission income' }),
    ],
  },
  { group: 'Finance', title: 'Wallets', to: '/admin/wallets', perm: 'wallet.read', keywords: 'incentive penalty balance payout add deduct' },
  { group: 'Finance', title: 'Settlements', to: '/admin/vendors/settlements/pending', perm: 'vendors.read', match: '/admin/vendors/settlements', keywords: 'payout', badges: [['pendingSettlements', 'orange', 'settlements to approve'], ['withdrawals', 'orange', 'withdrawal requests']] },
  { group: 'Finance', title: 'Refunds', to: '/admin/control-center/refunds', perm: 'payments.read' },
  {
    group: 'Catalog',
    title: 'Services',
    items: [
      item('Catalog Home', '/admin/user-categories/home', 'services.read', { keywords: 'user catalog' }),
      item('Categories', '/admin/user-categories/categories', 'services.read'),
      item('Brands', '/admin/user-categories/brands', 'services.read'),
      item('Services', '/admin/user-categories/sections', 'services.read'),
      item('Premium Services', '/admin/service-categories', 'services.read'),
      item('Service Management', '/admin/vendors/service-management', 'vendors.read'),
    ],
  },
  {
    group: 'Catalog',
    title: 'Vendor Catalog',
    items: [
      item('Vendor Services Catalog', '/admin/vendors/services-catalog', 'vendors.read'),
      item('Vendor Parts Catalog', '/admin/vendors/parts-catalog', 'vendors.read'),
      item('Vendor Offerings', '/admin/control-center/vendor-offerings', 'vendors.read'),
    ],
  },
  { group: 'Catalog', title: 'Plans', to: '/admin/plans', perm: 'services.read', keywords: 'subscription' },
  {
    group: 'Marketing',
    title: 'Website Content',
    items: [
      item('Home Content', '/admin/home-content', 'content.read'),
      item('CMS Content', '/admin/cms-content', 'content.read'),
      item('Trust Videos', '/admin/trust-videos', 'content.read'),
    ],
  },
  { group: 'Marketing', title: 'Banners & Offers', to: '/admin/banners', perm: 'content.read' },
  { group: 'Marketing', title: 'Reviews', to: '/admin/reviews', perm: 'content.read', keywords: 'ratings' },
  {
    group: 'System',
    title: 'Settings',
    items: [
      item('General Settings', '/admin/settings', 'settings.read'),
      item('Locations & Coverage', '/admin/settings/locations', 'services.read', { keywords: 'cities pincodes states service areas' }),
      item('Payment Config', '/admin/payments/config', 'payments.read'),
    ],
  },
  {
    group: 'System',
    title: 'Access Control',
    items: [
      item('Roles & Permissions', '/admin/control-center/roles', 'admins.manage', { keywords: 'admins access' }),
      item('Audit Logs', '/admin/control-center/audit-logs', 'audit.read', { keywords: 'history' }),
    ],
  },
  {
    group: 'System',
    title: 'Templates & Automation',
    items: [
      item('Notification Templates', '/admin/control-center/notification-templates', 'notifications.read'),
      item('Service Form Builder', '/admin/vendors/form-builder', 'vendors.read'),
      item('Project OS Templates', '/admin/vendors/project-templates', 'vendors.read'),
      item('Project Assignment Engine', '/admin/vendors/assignment-engine', 'vendors.read'),
    ],
  },
];
