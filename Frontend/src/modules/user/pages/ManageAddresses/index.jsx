import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { FiArrowLeft, FiPlus, FiMoreVertical, FiEdit2, FiTrash2, FiMapPin, FiCheck } from 'react-icons/fi';
import AddressSelectionModal from '../Checkout/components/AddressSelectionModal';
import ConfirmDialog from '../../../../components/common/ConfirmDialog';
import api from '../../../../services/api';
import { toAddressPayload, withoutHouseNumber } from '../../services/savedAddress';

const ManageAddresses = () => {
  const navigate = useNavigate();
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showMenu, setShowMenu] = useState(null);
  const [editingAddress, setEditingAddress] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [houseNumber, setHouseNumber] = useState('');

  // Fetch addresses on mount
  useEffect(() => {
    fetchAddresses();
  }, []);

  const fetchAddresses = async () => {
    try {
      const res = await api.get('/users/addresses');
      setAddresses(res.data?.data || []);
    } catch (error) {
      toast.error('Failed to load addresses');
    } finally {
      setLoading(false);
    }
  };

  const handleAddAddress = () => {
    setEditingAddress(null);
    setHouseNumber('');
    setShowAddModal(true);
  };

  const handleEdit = (address) => {
    setEditingAddress(address);
    setHouseNumber(address.houseNumber || '');
    setShowMenu(null);
    setShowAddModal(true);
  };

  const handleCloseModal = () => {
    setShowAddModal(false);
    setEditingAddress(null);
    setHouseNumber('');
  };

  // Runs one change, then reloads so the default flags stay right
  const runChange = async (request, success, failure) => {
    try {
      await request();
      toast.success(success);
      await fetchAddresses();
      return true;
    } catch (error) {
      toast.error(failure);
      return false;
    }
  };

  const handleSaveAddress = async (savedHouseNumber, locationObj, label) => {
    if (!locationObj) {
      toast.error('Please select a location on the map');
      return;
    }

    const payload = toAddressPayload(savedHouseNumber, locationObj, label, editingAddress);
    if (!payload) {
      toast.error('Move the pin to a more exact spot so we get the pincode');
      return;
    }

    const saved = await runChange(
      () => editingAddress
        ? api.put(`/users/addresses/${editingAddress._id}`, payload)
        : api.post('/users/addresses', payload),
      editingAddress ? 'Address updated' : 'Address added',
      'Failed to save address'
    );
    if (saved) handleCloseModal();
  };

  const handleSetDefault = (id) => {
    setShowMenu(null);
    runChange(() => api.put(`/users/addresses/${id}/default`), 'Default address updated', 'Failed to update default');
  };

  const handleDelete = () => {
    const id = deletingId;
    setDeletingId(null);
    runChange(() => api.delete(`/users/addresses/${id}`), 'Address deleted', 'Failed to delete address');
  };

  const handleMenuToggle = (addressId) => {
    setShowMenu(showMenu === addressId ? null : addressId);
  };

  return (
    <div className="min-h-screen bg-white pb-4">
      {/* Header */}
      <header className="bg-white shadow-sm sticky top-0 z-30">
        <div className="px-4 pt-4 pb-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate(-1)}
              className="p-2 hover:bg-gray-100 rounded-full transition-colors"
            >
              <FiArrowLeft className="w-5 h-5 text-black" />
            </button>
            <h1 className="text-xl font-bold text-black">Manage Addresses</h1>
          </div>
        </div>
      </header>

      <main className="px-4 py-4">


        {/* Saved Addresses Section */}
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-gray-400 uppercase tracking-wider">Saved Addresses</h2>
          {!loading && (
            <button
              onClick={handleAddAddress}
              className="flex items-center gap-1.5 text-sm font-bold text-[#10AFA5]"
            >
              <FiPlus className="w-4 h-4" />
              Add Address
            </button>
          )}
        </div>

        {/* Loading State */}
        {loading && addresses.length === 0 && (
          <div className="py-10 text-center">
            <div className="w-8 h-8 border-4 border-gray-100 border-t-[#10AFA5] rounded-full animate-spin mx-auto mb-3"></div>
            <p className="text-sm text-gray-500">Loading your addresses...</p>
          </div>
        )}

        {/* Empty State */}
        {!loading && addresses.length === 0 && (
          <div className="py-10 text-center bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200">
            <FiMapPin className="w-12 h-12 text-gray-300 mx-auto mb-2" />
            <p className="text-sm text-gray-500 font-medium">No saved addresses yet</p>
          </div>
        )}

        {/* Address List */}
        <div className="space-y-4">
          {addresses.map((address) => (
            <div
              key={address._id}
              className="bg-white border border-gray-200 rounded-xl p-4 relative"
            >
              {/* Menu Button */}
              <button
                onClick={() => handleMenuToggle(address._id)}
                className="absolute top-4 right-4 p-2 hover:bg-gray-100 rounded-full transition-colors"
              >
                <FiMoreVertical className="w-5 h-5 text-gray-600" />
              </button>

              {/* Menu Dropdown */}
              {showMenu === (address._id) && (
                <div className="absolute top-12 right-4 bg-white border border-gray-200 rounded-lg shadow-lg z-10 min-w-[120px]">
                  {!address.isDefault && (
                    <button
                      onClick={() => handleSetDefault(address._id)}
                      className="w-full flex items-center gap-2 px-4 py-2 hover:bg-gray-50 transition-colors text-left whitespace-nowrap"
                    >
                      <FiCheck className="w-4 h-4 text-gray-600" />
                      <span className="text-sm text-gray-700">Set as default</span>
                    </button>
                  )}
                  <button
                    onClick={() => handleEdit(address)}
                    className="w-full flex items-center gap-2 px-4 py-2 hover:bg-gray-50 transition-colors text-left"
                  >
                    <FiEdit2 className="w-4 h-4 text-gray-600" />
                    <span className="text-sm text-gray-700">Edit</span>
                  </button>
                  <button
                    onClick={() => { setShowMenu(null); setDeletingId(address._id); }}
                    className="w-full flex items-center gap-2 px-4 py-2 hover:bg-gray-50 transition-colors text-left text-red-600"
                  >
                    <FiTrash2 className="w-4 h-4" />
                    <span className="text-sm">Delete</span>
                  </button>
                </div>
              )}

              {/* Address Content */}
              <div className="pr-12">
                <div className="flex items-center gap-2 mb-2">
                  <span className="px-2 py-0.5 bg-gray-100 rounded text-xs font-bold uppercase text-gray-600">
                    {address.label || 'Home'}
                  </span>
                  {address.isDefault && (
                    <span className="px-2 py-0.5 bg-green-100 rounded text-xs font-bold uppercase text-green-700">
                      Default
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-700 mb-2 leading-relaxed font-medium">
                  {address.fullAddress}
                </p>
                <p className="text-xs text-gray-500">
                  {address.city}, {address.state} - {address.pincode}
                </p>
              </div>
            </div>
          ))}
        </div>
      </main>

      {/* Mounted only while open, so each add or edit starts clean */}
      {showAddModal && (
        <AddressSelectionModal
          isOpen
          onClose={handleCloseModal}
          houseNumber={houseNumber}
          onHouseNumberChange={setHouseNumber}
          onSave={handleSaveAddress}
          askLabel
          initialLabel={editingAddress?.label || 'Home'}
          initialLocation={editingAddress && {
            lat: editingAddress.latitude,
            lng: editingAddress.longitude,
            address: withoutHouseNumber(editingAddress)
          }}
        />
      )}

      <ConfirmDialog
        isOpen={!!deletingId}
        onClose={() => setDeletingId(null)}
        onConfirm={handleDelete}
        title="Delete address?"
        message="This address will be removed from your saved list."
        confirmLabel="Delete"
        type="danger"
      />

      {/* Close menu when clicking outside */}
      {showMenu && (
        <div
          className="fixed inset-0 z-0"
          onClick={() => setShowMenu(null)}
        />
      )}
    </div>
  );
};

export default ManageAddresses;

