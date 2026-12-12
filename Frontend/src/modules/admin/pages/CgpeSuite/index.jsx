import React, { useState } from 'react';
import VerificationLog from '../../components/common/VerificationLog';
import { Status } from '../../components/common/VerificationParts';
import { words } from '../../utils/words';
import { Page, Tabs } from '../ControlCenter/ui';

const STATUSES = ['verified', 'failed', 'not_found'];
const statusColumn = { key: 'verificationStatus', label: 'Status', render: (r) => <Status value={r.verificationStatus} /> };

const LOGS = {
  upi: {
    title: 'UPI checks',
    url: '/verification/admin/upi-verifications',
    searchKey: 'q',
    searchLabel: 'UPI ID, mobile or name',
    statuses: STATUSES,
    recheck: true,
    name: (r) => r.vpa || r.mobile || '—',
    columns: [
      { key: 'kind', label: 'Checked by', render: (r) => (r.kind === 'vpa' ? 'UPI ID' : words(r.kind)) },
      { key: 'vpa', label: 'UPI ID / Mobile', render: (r) => <span className="font-mono text-xs">{r.vpa || r.mobile || '—'}</span> },
      { key: 'holder', label: 'Name', render: (r) => r.accountHolderName || r.mobileLinkedName || '—' },
      statusColumn
    ],
    extra: (r) => r.accountHolderName && <p>Account holder: <b>{r.accountHolderName}</b></p>
  },
  location: {
    title: 'Location checks',
    url: '/verification/admin/location-verifications',
    searchKey: 'city',
    searchLabel: 'City',
    statuses: STATUSES,
    name: (r) => r.displayName || '—',
    columns: [
      { key: 'displayName', label: 'Place' },
      { key: 'city', label: 'City' },
      { key: 'purpose', label: 'Purpose', render: (r) => words(r.purpose) },
      statusColumn
    ]
  }
};

/** Admin — UPI and location verification logs (CGPE suite). The page title comes from the admin header. */
export default function CgpeSuiteAdmin() {
  const [tab, setTab] = useState('upi');
  return (
    <Page>
      <Tabs items={[['upi', 'UPI / Mobile'], ['location', 'Locations']]} value={tab} onChange={setTab} />
      {/* keyed so filters and the open record don't carry across tabs */}
      <VerificationLog key={tab} config={LOGS[tab]} />
    </Page>
  );
}
