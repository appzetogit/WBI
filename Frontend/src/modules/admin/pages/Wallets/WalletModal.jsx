import React, { useState } from 'react';
import api from '../../../../services/api';
import { hasAdminPermission } from '../../utils/adminPermissions';
import { Modal, Button, Field, Loading, ErrorBox, Table, Empty } from '../ControlCenter/ui';
import { useApi, act, inr, when, inputCls } from '../ControlCenter/helpers';
import Select from '../../components/common/Select';

const ACTIONS = {
  incentive: 'Incentive (add money)',
  penalty: 'Penalty (deduct money)',
  payout: 'Payout already made (reduce balance)',
};

const round2 = (n) => Math.round(n * 100) / 100;

/** What the balances will be after the change. */
const preview = (type, wallet, action, amount) => {
  if (type === 'vendor' && action === 'penalty') {
    return { label: 'Dues owed to you', before: wallet.dues, after: round2(wallet.dues + amount) };
  }
  const sign = action === 'incentive' ? 1 : -1;
  return {
    label: type === 'vendor' ? 'Earnings' : 'Balance',
    before: wallet.balance,
    after: round2(wallet.balance + sign * amount),
  };
};

const WalletModal = ({ type, id, onClose, onChanged }) => {
  const details = useApi(`/admin/wallets/${type}/${id}`);
  const [action, setAction] = useState('incentive');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [requestId, setRequestId] = useState(null); // set while waiting for confirmation
  const [saving, setSaving] = useState(false);

  const wallet = details.data;
  const value = Number(amount);
  const change = wallet && value > 0 ? preview(type, wallet, action, value) : null;
  const tooMuch = Boolean(change) && change.after < 0 && action !== 'incentive';

  const review = (event) => {
    event.preventDefault();
    // One id per confirmation, so pressing Confirm twice cannot pay twice
    setRequestId(`${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
  };

  const confirm = async () => {
    setSaving(true);
    const done = await act(
      () => api.post(`/admin/wallets/${type}/${id}/adjust`, { action, amount: value, reason, requestId }),
      'Wallet updated'
    );
    setSaving(false);
    if (!done) return;
    setRequestId(null);
    setAmount('');
    setReason('');
    details.reload();
    onChanged();
  };

  return (
    <Modal title={wallet ? wallet.name : 'Wallet'} onClose={onClose} wide>
      {!wallet && details.loading && <Loading />}
      {details.error && <ErrorBox error={details.error} onRetry={details.reload} />}
      {wallet && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-6">
            <div>
              <div className="text-xs font-bold uppercase text-gray-400">{type === 'vendor' ? 'Earnings' : 'Balance'}</div>
              <div className="text-2xl font-extrabold">{inr(wallet.balance)}</div>
            </div>
            {type === 'vendor' && (
              <div>
                <div className="text-xs font-bold uppercase text-gray-400">Dues owed to you</div>
                <div className="text-2xl font-extrabold">{inr(wallet.dues)}</div>
              </div>
            )}
            {type === 'b2b' && (
              <div>
                <div className="text-xs font-bold uppercase text-gray-400">Reserved for jobs</div>
                <div className="text-2xl font-extrabold">{inr(wallet.reserved)}</div>
              </div>
            )}
          </div>

          {hasAdminPermission('wallet.manage') && (
            <form onSubmit={review} className="space-y-3 border border-gray-200 rounded-xl p-4">
              <fieldset disabled={Boolean(requestId)} className="grid sm:grid-cols-2 gap-3">
                <Field label="Type">
                  <Select value={action} onChange={(e) => setAction(e.target.value)} className={inputCls}>
                    {Object.entries(ACTIONS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </Select>
                </Field>
                <Field label="Amount (₹)">
                  <input type="number" min="0.01" max="500000" step="0.01" required value={amount}
                    onChange={(e) => setAmount(e.target.value)} className={inputCls} />
                </Field>
                <div className="sm:col-span-2">
                  <Field label="Reason (shown in their history)">
                    <input type="text" required maxLength={300} value={reason}
                      onChange={(e) => setReason(e.target.value)} className={inputCls} />
                  </Field>
                </div>
              </fieldset>

              {tooMuch && <p className="text-sm text-red-600">That is more than the {change.label.toLowerCase()} available.</p>}

              {requestId ? (
                <div className="bg-amber-50 rounded-lg p-3 space-y-2">
                  <p className="text-sm text-gray-800">
                    {change.label} for <b>{wallet.name}</b> will change from <b>{inr(change.before)}</b> to <b>{inr(change.after)}</b>.
                  </p>
                  <div className="flex gap-2">
                    <Button onClick={confirm} disabled={saving}>{saving ? 'Saving…' : 'Confirm'}</Button>
                    <Button variant="ghost" onClick={() => setRequestId(null)} disabled={saving}>Back</Button>
                  </div>
                </div>
              ) : (
                <Button type="submit" disabled={!change || tooMuch || !reason.trim()}>Review change</Button>
              )}
            </form>
          )}

          <div>
            <h4 className="text-sm font-bold text-gray-800 mb-2">Recent history</h4>
            {wallet.history.length === 0 ? <Empty>No transactions yet.</Empty> : (
              <Table
                rows={wallet.history}
                columns={[
                  { key: 'at', label: 'When', render: (r) => when(r.at) },
                  { key: 'type', label: 'Type', render: (r) => String(r.type).replace(/_/g, ' ') },
                  { key: 'amount', label: 'Amount', render: (r) => inr(r.amount) },
                  { key: 'note', label: 'Note' },
                ]}
              />
            )}
          </div>
        </div>
      )}
    </Modal>
  );
};

export default WalletModal;
