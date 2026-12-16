import React, { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import adminWorkerService from '../../../../services/adminWorkerService';
import DocumentPreviewModal from '../../../../components/documents/DocumentPreviewModal';
import EngineerAdminControls from '../../components/people/EngineerAdminControls';
import RadiusSettingBadge from '../../components/people/RadiusSettingBadge';
import PersonDetail from '../../components/people/PersonDetail';
import { DetailField, Section, FieldGrid, EmailValue, DocThumb } from '../../components/people/detailUi';
import { display, longDate } from '../../utils/detailFormat';
import { errMsg } from '../ControlCenter/helpers';

const service = {
  approve: adminWorkerService.approveWorker,
  reject: adminWorkerService.rejectWorker,
  toggle: adminWorkerService.toggleStatus,
  remove: adminWorkerService.deleteWorker
};

const documentsOf = (w) => [
  { label: 'Aadhar Front', url: w.aadhar?.document || w.documents?.aadhaarFrontUrl || w.documents?.aadhaar },
  { label: 'Aadhar Back', url: w.aadhar?.backDocument || w.documents?.aadhaarBackUrl },
  { label: 'PAN Document', url: w.pan?.document || w.documents?.pan },
  ...(w.uploadedDocuments || []).flatMap((d) => [
    { label: String(d.key || 'Document').replace(/_/g, ' '), url: d.url, status: d.status },
    { label: `${String(d.key || 'Document').replace(/_/g, ' ')} (back)`, url: d.backUrl, status: d.status }
  ])
].filter((d, i, all) => d.url && all.findIndex((x) => x.url === d.url) === i);

const WorkerDetail = () => {
  const { workerId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const response = await adminWorkerService.getWorkerDetails(workerId);
      if (!response.success || !response.data?.worker) throw new Error(response.message);
      setData(response.data);
    } catch (e) {
      setError(errMsg(e, 'Failed to load worker'));
    }
  }, [workerId]);

  useEffect(() => { load(); }, [load]);

  const worker = data?.worker;

  const renderProfile = () => {
    const stats = data.stats || {};
    const categories = worker.serviceCategories?.length ? worker.serviceCategories : worker.serviceCategory;
    return (
      <div className="space-y-6">
        <FieldGrid>
          <DetailField label="Jobs">{stats.totalJobs || 0}</DetailField>
          <DetailField label="Completed">{stats.completedJobs || 0}</DetailField>
          <DetailField label="Rating">{worker.totalReviews ? `${worker.rating} (${worker.totalReviews} reviews)` : '—'}</DetailField>
        </FieldGrid>

        <Section title="Personal Information">
          <FieldGrid>
            <DetailField label="Name">{display(worker.name)}</DetailField>
            <DetailField label="Email"><EmailValue person={worker} /></DetailField>
            <DetailField label="Phone">{display(worker.phone)}</DetailField>
            <DetailField label="DOB">{longDate(worker.dob)}</DetailField>
            <DetailField label="Gender">{display(worker.gender)}</DetailField>
            <DetailField label="Registered">{longDate(worker.createdAt)}</DetailField>
          </FieldGrid>
        </Section>

        <EngineerAdminControls kind="workers" person={worker} onSaved={load} />

        <Section title="Skills & Services">
          <FieldGrid>
            <DetailField label="Service Categories">{display(categories)}</DetailField>
            <DetailField label="Sub-services">{display(worker.subServices?.map((s) => s.name).filter(Boolean))}</DetailField>
            <DetailField label="Skills">{display(worker.secondarySkills)}</DetailField>
            <DetailField label="Experience">{display(worker.experience)}</DetailField>
            <DetailField label="Work Type">{display(worker.workType)}</DetailField>
            <DetailField label="Availability">{display(worker.availability)}</DetailField>
            <DetailField label="Own Tools">{display(worker.workTools?.ownTools)}</DetailField>
            <DetailField label="Vehicle">{display(worker.workTools?.vehicleAvailable)}</DetailField>
            <DetailField label="Vehicle Type">{display(worker.workTools?.vehicleType)}</DetailField>
          </FieldGrid>
        </Section>

        <Section title="Address">
          <FieldGrid>
            <DetailField label="Address">{display(worker.address?.addressLine1 || worker.address?.fullAddress)}</DetailField>
            <DetailField label="City">{display(worker.address?.city)}</DetailField>
            <DetailField label="State">{display(worker.address?.state)}</DetailField>
            <DetailField label="Pincode">{display(worker.address?.pincode)}</DetailField>
            <DetailField label="Service Radius (km)">
              <RadiusSettingBadge
                roleType="worker"
                partnerId={worker._id || workerId}
                useDefaultRadius={worker.workLocations?.useDefaultRadius !== false}
                radiusKm={worker.workLocations?.serviceRadius}
                onUpdated={load}
              />
            </DetailField>
            <DetailField label="Phone Verified">{display(worker.isPhoneVerified)}</DetailField>
            <DetailField label="Available Cities">{display(worker.workLocations?.availableCities)}</DetailField>
          </FieldGrid>
        </Section>

        <Section title="Identity & Bank">
          <FieldGrid>
            <DetailField label="Aadhar">{display(worker.aadhar?.number)}</DetailField>
            <DetailField label="PAN">{display(worker.pan?.number)}</DetailField>
            <DetailField label="Account Holder">{display(worker.bankDetails?.accountHolder)}</DetailField>
            <DetailField label="Account Number">{display(worker.bankDetails?.accountNumber)}</DetailField>
            <DetailField label="IFSC">{display(worker.bankDetails?.ifscCode)}</DetailField>
            <DetailField label="Bank Name">{display(worker.bankDetails?.bankName)}</DetailField>
            <DetailField label="UPI">{display(worker.bankDetails?.upiId)}</DetailField>
          </FieldGrid>
        </Section>
      </div>
    );
  };

  const renderDocuments = () => {
    const documents = documentsOf(worker);
    if (!documents.length) return <p className="text-sm text-gray-500">No documents uploaded.</p>;
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {documents.map((doc) => <DocThumb key={doc.url} {...doc} onPreview={setPreview} />)}
      </div>
    );
  };

  return (
    <>
      <PersonDetail kind="workers" id={workerId} person={worker} error={error} reload={load} service={service}
        renderProfile={renderProfile} renderDocuments={renderDocuments} />
      <DocumentPreviewModal open={Boolean(preview?.url)} url={preview?.url} title={preview?.title || 'Document'} onClose={() => setPreview(null)} />
    </>
  );
};

export default WorkerDetail;
