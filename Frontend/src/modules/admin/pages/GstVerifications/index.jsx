import React from 'react';
import VerificationLog from '../../components/common/VerificationLog';
import { Status, Fields } from '../../components/common/VerificationParts';
import { words } from '../../utils/words';
import { Page } from '../ControlCenter/ui';

const CONFIG = {
  title: 'GST checks',
  url: '/verification/admin/gst-verifications',
  searchKey: 'gstin',
  searchLabel: 'GSTIN',
  statuses: ['verified', 'failed', 'cancelled_gst', 'suspended_gst', 'admin_approved', 'admin_rejected'],
  recheck: true,
  override: 'GST',
  name: (r) => r.gstin,
  columns: [
    { key: 'gstin', label: 'GSTIN', render: (r) => <span className="font-mono text-xs">{r.gstin}</span> },
    { key: 'entityType', label: 'Belongs to', render: (r) => (r.entityType === 'b2b' ? 'B2B company' : words(r.entityType)) },
    { key: 'verificationStatus', label: 'Status', render: (r) => <Status value={r.verificationStatus} /> }
  ],
  extra: (r) => <Fields data={r.profile} />
};

/** Admin — GST verification logs. The page title comes from the admin header. */
export default function GstVerificationsAdmin() {
  return <Page><VerificationLog config={CONFIG} /></Page>;
}
