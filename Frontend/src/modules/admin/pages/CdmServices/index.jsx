import React, { useState, useEffect } from 'react';
import { FiSearch, FiEye, FiTrash2, FiMapPin, FiCalendar, FiClock, FiActivity, FiX, FiCheckCircle, FiCpu, FiAlertTriangle, FiDollarSign } from 'react-icons/fi';
import toast from 'react-hot-toast';
import api from '../../../../services/api';
import dayjs from 'dayjs';

const CdmServices = () => {
  const [enquiries, setEnquiries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedEnquiry, setSelectedEnquiry] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    fetchEnquiries();
  }, []);

  const fetchEnquiries = async () => {
    try {
      const res = await api.get('/admin/cdmservice-enquiries');
      if (res.data.success) {
        setEnquiries(res.data.data);
      }
    } catch (error) {
      toast.error('Failed to fetch CDM service enquiries');
    } finally {
      setLoading(false);
    }
  };

  const updateStatus = async (id, newStatus) => {
    try {
      const res = await api.put(`/admin/cdmservice-enquiries/${id}/status`, { status: newStatus });
      if (res.data.success) {
        toast.success('Status updated successfully');
        fetchEnquiries();
        if (selectedEnquiry && selectedEnquiry._id === id) {
          setSelectedEnquiry({ ...selectedEnquiry, status: newStatus });
        }
      }
    } catch (error) {
      toast.error('Failed to update status');
    }
  };

  const deleteEnquiry = async (id) => {
    if (window.confirm('Are you sure you want to delete this enquiry?')) {
      try {
        const res = await api.delete(`/admin/cdmservice-enquiries/${id}`);
        if (res.data.success) {
          toast.success('Enquiry deleted successfully');
          fetchEnquiries();
          setIsModalOpen(false);
        }
      } catch (error) {
        toast.error('Failed to delete enquiry');
      }
    }
  };

  const filteredEnquiries = enquiries.filter(enq => 
    enq.organizationName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    enq.terminalId?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    enq.fullName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    enq.city?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getStatusBadge = (status) => {
    const styles = {
      'New': 'bg-blue-100 text-blue-800 border-blue-200',
      'Technician Assigned': 'bg-purple-100 text-purple-800 border-purple-200',
      'In Progress': 'bg-yellow-100 text-yellow-800 border-yellow-200',
      'Completed': 'bg-green-100 text-green-800 border-green-200',
      'Closed': 'bg-gray-100 text-gray-800 border-gray-200'
    };
    return <span className={`px-3 py-1 rounded-full text-xs font-medium border ${styles[status] || styles['New']}`}>{status}</span>;
  };

  const getUrgencyBadge = (urgency) => {
    if (urgency?.includes('Emergency') || urgency?.includes('Same day') || urgency?.includes('ASAP')) {
      return <span className="px-2 py-1 bg-red-50 text-red-600 rounded text-xs font-bold border border-red-100 flex items-center gap-1"><FiAlertTriangle /> {urgency}</span>;
    }
    return <span className="px-2 py-1 bg-gray-50 text-gray-600 rounded text-xs border border-gray-200">{urgency}</span>;
  };

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">CDM / CRM Leads</h1>
          <p className="text-gray-500 text-sm mt-1">Manage cash deposit machine faults, jams, and maintenance requests</p>
        </div>
        <div className="bg-blue-50 text-blue-600 px-4 py-2 rounded-lg font-medium border border-blue-100">
          Total Leads: {enquiries.length}
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
          <div className="relative w-96">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input 
              type="text" 
              placeholder="Search by bank, terminal ID, name or city..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#10AFA5] bg-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-sm border-b border-gray-100">
                <th className="p-4 font-medium">Bank / Branch</th>
                <th className="p-4 font-medium">Terminal ID</th>
                <th className="p-4 font-medium">Service Required</th>
                <th className="p-4 font-medium">Urgency</th>
                <th className="p-4 font-medium">Date</th>
                <th className="p-4 font-medium">Status</th>
                <th className="p-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan="7" className="p-8 text-center text-gray-500">
                    <div className="flex justify-center items-center gap-2">
                      <div className="w-5 h-5 border-2 border-[#10AFA5] border-t-transparent rounded-full animate-spin"></div>
                      Loading enquiries...
                    </div>
                  </td>
                </tr>
              ) : filteredEnquiries.length === 0 ? (
                <tr>
                  <td colSpan="7" className="p-8 text-center text-gray-500">No enquiries found</td>
                </tr>
              ) : (
                filteredEnquiries.map((enq) => (
                  <tr key={enq._id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="p-4">
                      <div className="font-medium text-gray-800">{enq.organizationName}</div>
                      <div className="text-xs text-gray-500 flex items-center gap-1 mt-1"><FiMapPin className="text-gray-400" /> {enq.city} ({enq.branchNameCode})</div>
                    </td>
                    <td className="p-4">
                      <div className="text-sm font-medium text-gray-800">{enq.terminalId}</div>
                      <div className="text-xs text-gray-500">{enq.cdmBrand} • {enq.cdmType}</div>
                    </td>
                    <td className="p-4">
                      <div className="text-sm text-gray-800 truncate max-w-[200px]">{enq.serviceRequired}</div>
                      {enq.cashStuck === 'Yes' && <div className="text-xs text-red-500 font-medium flex items-center mt-1"><FiAlertTriangle className="mr-1"/> Cash Stuck</div>}
                    </td>
                    <td className="p-4">{getUrgencyBadge(enq.urgency)}</td>
                    <td className="p-4 text-sm text-gray-600">{dayjs(enq.createdAt).format('DD MMM YYYY')}</td>
                    <td className="p-4">{getStatusBadge(enq.status)}</td>
                    <td className="p-4 text-right">
                      <button 
                        onClick={() => { setSelectedEnquiry(enq); setIsModalOpen(true); }}
                        className="p-2 text-gray-600 hover:text-[#10AFA5] hover:bg-teal-50 rounded-lg transition-colors"
                        title="View Details"
                      >
                        <FiEye className="text-lg" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Details Modal */}
      {isModalOpen && selectedEnquiry && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
            
            {/* Header */}
            <div className="p-6 border-b border-gray-100 flex justify-between items-start bg-gray-50">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <div className="p-2 bg-[#E8F5F1] text-[#10AFA5] rounded-lg"><FiCpu className="text-xl" /></div>
                  <h2 className="text-2xl font-bold text-gray-800">CDM / CRM Request</h2>
                  {getStatusBadge(selectedEnquiry.status)}
                </div>
                <p className="text-gray-500 flex items-center gap-2 text-sm">
                  <FiCalendar /> Submitted on {dayjs(selectedEnquiry.createdAt).format('DD MMM YYYY, hh:mm A')}
                </p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-gray-200 rounded-full transition-colors"><FiX className="text-xl text-gray-500" /></button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto flex-1 bg-white">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* Left Col - Details */}
                <div className="lg:col-span-2 space-y-6">
                  
                  {/* Client Info */}
                  <div className="bg-gray-50 rounded-xl p-5 border border-gray-100">
                    <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider mb-4 flex items-center gap-2"><FiCheckCircle className="text-[#10AFA5]"/> Client & Branch Info</h3>
                    <div className="grid grid-cols-2 gap-y-4 gap-x-6">
                      <div><p className="text-xs text-gray-500">Bank/Organization</p><p className="font-medium text-gray-800">{selectedEnquiry.organizationName}</p></div>
                      <div><p className="text-xs text-gray-500">Branch Name & Code</p><p className="font-medium text-gray-800">{selectedEnquiry.branchNameCode}</p></div>
                      <div><p className="text-xs text-gray-500">Contact Person</p><p className="font-medium text-gray-800">{selectedEnquiry.fullName} <span className="text-gray-400 text-xs">({selectedEnquiry.designation})</span></p></div>
                      <div><p className="text-xs text-gray-500">Contact Details</p><p className="font-medium text-gray-800">{selectedEnquiry.phone} / {selectedEnquiry.email}</p></div>
                      <div className="col-span-2"><p className="text-xs text-gray-500">Branch Address</p><p className="font-medium text-gray-800">{selectedEnquiry.branchAddress}, {selectedEnquiry.city}</p></div>
                    </div>
                  </div>

                  {/* CDM Details */}
                  <div className="bg-gray-50 rounded-xl p-5 border border-gray-100">
                    <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider mb-4 flex items-center gap-2"><FiCpu className="text-indigo-500"/> Machine Details</h3>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-y-4 gap-x-6">
                      <div className="col-span-2 md:col-span-1"><p className="text-xs text-gray-500">Type & Brand</p><p className="font-medium text-gray-800">{selectedEnquiry.cdmType} ({selectedEnquiry.cdmBrand})</p></div>
                      <div><p className="text-xs text-gray-500">Terminal ID</p><p className="font-medium text-gray-800">{selectedEnquiry.terminalId}</p></div>
                      <div><p className="text-xs text-gray-500">Machine Count</p><p className="font-medium text-gray-800">{selectedEnquiry.numberOfMachines}</p></div>
                      {selectedEnquiry.cdmModelNumber && <div><p className="text-xs text-gray-500">Model Number</p><p className="font-medium text-gray-800">{selectedEnquiry.cdmModelNumber}</p></div>}
                    </div>
                  </div>

                  {/* Fault / Issue Requirements */}
                  <div className={`${selectedEnquiry.cashStuck === 'Yes' || selectedEnquiry.machineStatus === 'Out of service' ? 'bg-red-50 border-red-100' : 'bg-orange-50 border-orange-100'} rounded-xl p-5 border`}>
                    <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider mb-4 flex items-center gap-2">
                      <FiActivity className={selectedEnquiry.cashStuck === 'Yes' ? 'text-red-500' : 'text-orange-500'}/> Fault & Service Required
                    </h3>
                    <div className="grid grid-cols-2 gap-y-4 gap-x-6 mb-4">
                      <div><p className="text-xs text-gray-500">Service Required</p><p className="font-bold text-gray-800">{selectedEnquiry.serviceRequired}</p></div>
                      <div><p className="text-xs text-gray-500">Machine Status</p><p className="font-medium text-gray-800">{selectedEnquiry.machineStatus}</p></div>
                      <div><p className="text-xs text-gray-500">Issue Started</p><p className="font-medium text-gray-800">{selectedEnquiry.issueStartTime}</p></div>
                      <div><p className="text-xs text-gray-500">Error Code</p><p className="font-medium text-gray-800">{selectedEnquiry.errorCode || 'None'}</p></div>
                    </div>
                    {selectedEnquiry.issueDescription && (
                      <div><p className="text-xs text-gray-500">Issue Description</p><p className="text-sm text-gray-800 bg-white p-3 rounded-lg border mt-1 whitespace-pre-wrap">{selectedEnquiry.issueDescription}</p></div>
                    )}
                  </div>

                  {/* Machine Status (Cash & AMC) */}
                  <div className="bg-gray-50 rounded-xl p-5 border border-gray-100">
                    <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider mb-4 flex items-center gap-2"><FiDollarSign className="text-yellow-600"/> Cash Status & AMC History</h3>
                    <div className="grid grid-cols-2 gap-y-4 gap-x-6">
                      <div><p className="text-xs text-gray-500">Cash Stuck?</p><p className={`font-bold ${selectedEnquiry.cashStuck === 'Yes' ? 'text-red-500' : 'text-gray-800'}`}>{selectedEnquiry.cashStuck}</p></div>
                      {selectedEnquiry.cashStuck === 'Yes' && <div><p className="text-xs text-gray-500">Amount Stuck</p><p className="font-medium text-red-500">{selectedEnquiry.cashAmountStuck || 'Not specified'}</p></div>}
                      <div><p className="text-xs text-gray-500">Last Reconciliation</p><p className="font-medium text-gray-800">{selectedEnquiry.lastReconciliation}</p></div>
                      <div><p className="text-xs text-gray-500">Last Maintenance</p><p className="font-medium text-gray-800">{selectedEnquiry.lastMaintenance}</p></div>
                      <div><p className="text-xs text-gray-500">Under Warranty?</p><p className="font-medium text-gray-800">{selectedEnquiry.underWarranty}</p></div>
                      <div><p className="text-xs text-gray-500">Existing AMC?</p><p className="font-medium text-gray-800">{selectedEnquiry.existingAmc}</p></div>
                      {selectedEnquiry.existingAmc === 'Yes' && <div className="col-span-2"><p className="text-xs text-gray-500">AMC Provider Details</p><p className="font-medium text-gray-800">{selectedEnquiry.amcProviderDetails}</p></div>}
                    </div>
                  </div>

                  {/* Visit & Logistics */}
                  <div className="bg-gray-50 rounded-xl p-5 border border-gray-100">
                    <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider mb-4 flex items-center gap-2"><FiClock className="text-blue-500"/> Visit & Logistics</h3>
                    <div className="grid grid-cols-2 gap-y-4 gap-x-6">
                      <div><p className="text-xs text-gray-500">Urgency</p><div className="mt-1">{getUrgencyBadge(selectedEnquiry.urgency)}</div></div>
                      <div><p className="text-xs text-gray-500">Preferred Visit</p><p className="font-medium text-gray-800">{selectedEnquiry.preferredVisitDate ? dayjs(selectedEnquiry.preferredVisitDate).format('DD MMM YYYY') : 'Any Date'} ({selectedEnquiry.preferredTimeSlot})</p></div>
                      <div><p className="text-xs text-gray-500">Site Contact</p><p className="font-medium text-gray-800">{selectedEnquiry.siteContactName || 'N/A'}</p></div>
                      <div><p className="text-xs text-gray-500">Site Phone</p><p className="font-medium text-gray-800">{selectedEnquiry.siteContactNumber || 'N/A'}</p></div>
                      <div className="col-span-2"><p className="text-xs text-gray-500">Security / Custodian Present?</p><p className="font-medium text-gray-800">{selectedEnquiry.securityAvailable}</p></div>
                    </div>
                  </div>

                </div>

                {/* Right Col - Sidebar */}
                <div className="space-y-6">
                  {/* Status Update */}
                  <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
                    <h3 className="text-sm font-bold text-gray-800 mb-3">Update Status</h3>
                    <select 
                      value={selectedEnquiry.status}
                      onChange={(e) => updateStatus(selectedEnquiry._id, e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#10AFA5] text-sm"
                    >
                      <option value="New">New</option>
                      <option value="Technician Assigned">Technician Assigned</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Completed">Completed</option>
                      <option value="Closed">Closed</option>
                    </select>
                  </div>

                  {/* Required Documents */}
                  <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
                    <h3 className="text-sm font-bold text-gray-800 mb-3">Required Documents</h3>
                    <ul className="space-y-2 text-sm text-gray-600">
                      <li className="flex items-center gap-2"><FiCheckCircle className={selectedEnquiry.needCompletionReport === 'Yes' ? 'text-[#10AFA5]' : 'text-gray-300'}/> Job Completion Report</li>
                      <li className="flex items-center gap-2"><FiCheckCircle className={selectedEnquiry.needReconciliationDoc === 'Yes' ? 'text-[#10AFA5]' : 'text-gray-300'}/> Cash Reconciliation Doc</li>
                    </ul>
                  </div>

                  {/* Attachments */}
                  <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
                    <h3 className="text-sm font-bold text-gray-800 mb-3">Attachments ({selectedEnquiry.attachments?.length || 0})</h3>
                    {selectedEnquiry.attachments?.length > 0 ? (
                      <div className="space-y-2">
                        {selectedEnquiry.attachments.map((file, i) => (
                          <a key={i} href={file.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 p-2 hover:bg-gray-50 rounded border border-gray-100 text-sm text-[#10AFA5] transition-colors">
                            <FiActivity /> <span className="truncate">{file.filename || `Attachment ${i+1}`}</span>
                          </a>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-gray-500 text-center py-4 bg-gray-50 rounded-lg">No files attached</p>
                    )}
                  </div>

                  {/* Delete Action */}
                  <div className="pt-4 border-t border-gray-100">
                    <button 
                      onClick={() => deleteEnquiry(selectedEnquiry._id)}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg font-medium transition-colors"
                    >
                      <FiTrash2 /> Delete Lead
                    </button>
                  </div>
                </div>

              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CdmServices;
