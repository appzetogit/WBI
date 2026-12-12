import React from 'react';
import VerificationLog from '../../components/common/VerificationLog';
import { Status, Fields } from '../../components/common/VerificationParts';
import { Page } from '../ControlCenter/ui';

const CONFIG = {
  title: 'CIN checks',
  url: '/verification/admin/cin-verifications',
  searchKey: 'q',
  searchLabel: 'CIN or company name',
  statuses: ['verified', 'failed', 'inactive_company', 'admin_approved', 'admin_rejected'],
  recheck: true,
  override: 'CIN',
  exportName: 'cin-verifications',
  name: (r) => r.cin,
  columns: [
    { key: 'cin', label: 'CIN', render: (r) => <span className="font-mono text-xs">{r.cin}</span> },
    { key: 'company', label: 'Company', render: (r) => r.profile?.companyName || '—' },
    { key: 'verificationStatus', label: 'Status', render: (r) => <Status value={r.verificationStatus} /> }
  ],
  extra: (r) => (
    <>
      <Fields data={r.profile} />
      {r.profile?.presentDirectors?.length > 0 && (
        <div>
          <p className="text-[10px] uppercase text-gray-400 font-bold mb-1">Directors</p>
          <ul className="space-y-1">
            {r.profile.presentDirectors.map((d, i) => (
              <li key={i} className="text-xs border border-gray-100 rounded-lg px-2 py-1">{[d.name, d.dinPan, d.dateOfAppointment].filter(Boolean).join(' · ')}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
};

/** Admin — CIN / MCA verification logs. The page title comes from the admin header. */
export default function CinVerificationsAdmin() {
  return <Page><VerificationLog config={CONFIG} /></Page>;
}
