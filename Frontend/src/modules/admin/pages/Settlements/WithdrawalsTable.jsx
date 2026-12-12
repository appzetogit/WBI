import React from 'react';
import { Table, Empty, Badge, Button } from '../ControlCenter/ui';
import { inr, when, statusTone } from '../ControlCenter/helpers';
import { requesterOf } from '../../utils/withdrawal';

const BANK_FIELDS = [
  ['accountHolderName', 'Name'],
  ['accountNumber', 'A/C'],
  ['ifscCode', 'IFSC'],
  ['bankName', 'Bank'],
  ['upiId', 'UPI']
];

/** Shown in full: the admin types these into the bank to make the transfer */
const PayTo = ({ details }) => {
  const bank = { ...details, accountNumber: details?.accountNumber || details?.accountNumberMasked };
  const rows = BANK_FIELDS.filter(([key]) => bank[key]);
  if (!rows.length) return <span className="text-red-600 font-semibold">No bank details</span>;
  return (
    <div className="space-y-0.5 text-xs">
      {rows.map(([key, label]) => (
        <div key={key} className="whitespace-nowrap">
          <span className="text-gray-400">{label}: </span>
          <span className="font-semibold text-gray-800">{bank[key]}</span>
        </div>
      ))}
    </div>
  );
};

const WithdrawalsTable = ({ requests, onApprove, onReject, onRetry, busy }) => {
  if (!requests.length) return <Empty>No pending withdrawal requests. All settled!</Empty>;
  return (
    <Table
      rows={requests}
      columns={[
        {
          key: 'requester', label: 'Requester',
          render: (r) => {
            const who = requesterOf(r);
            return (
              <div>
                <div className={`font-bold ${who.name ? 'text-gray-900' : 'text-red-600'}`}>{who.name || `Unknown ${who.type.toLowerCase()}`}</div>
                <div className="text-xs text-gray-500">{who.type}{who.contact && ` • ${who.contact}`}</div>
                {!who.name && <div className="text-xs text-red-600">Account not found, so this cannot be approved.</div>}
              </div>
            );
          }
        },
        {
          key: 'amount', label: 'Amount',
          render: (r) => (
            <div className="whitespace-nowrap">
              <div className="font-bold text-gray-900">{inr(r.amount)}</div>
              {r.netAmount > 0 && r.netAmount !== r.amount && <div className="text-xs text-gray-500">transfer {inr(r.netAmount)}</div>}
              {/* Only the old earnings flow checks the balance at approval time */}
              {r.source === 'legacy_earnings' && (r.vendorId?.wallet?.earnings || 0) < r.amount && (
                <div className="text-xs text-red-600">only {inr(r.vendorId?.wallet?.earnings)} available</div>
              )}
            </div>
          )
        },
        { key: 'payTo', label: 'Pay to', render: (r) => <PayTo details={r.bankDetails} /> },
        { key: 'requestDate', label: 'Requested', render: (r) => <span className="whitespace-nowrap">{when(r.requestDate)}</span> },
        {
          key: 'status', label: 'Status',
          render: (r) => (
            <div>
              <span className="whitespace-nowrap"><Badge tone={statusTone(r.status)}>{String(r.status || 'pending').replace(/_/g, ' ')}</Badge></span>
              {(r.failureReason || r.adminNotes) && <div className="text-xs text-gray-500 mt-1 max-w-[180px]">{r.failureReason || r.adminNotes}</div>}
            </div>
          )
        },
        {
          key: 'actions', label: '',
          render: (r) => {
            const unknown = !requesterOf(r).name;
            return (
              <div className="flex justify-end gap-2 whitespace-nowrap">
                {r.status === 'failed'
                  ? <Button disabled={busy || unknown} onClick={() => onRetry(r)}>Retry payout</Button>
                  : <Button disabled={busy || unknown} onClick={() => onApprove(r)}>{r.status === 'awaiting_manual_transfer' ? 'Enter UTR' : 'Approve'}</Button>}
                <Button variant="ghost" className="!text-red-600" onClick={() => onReject(r)}>Reject</Button>
              </div>
            );
          }
        }
      ]}
    />
  );
};

export default WithdrawalsTable;
