import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FiShield } from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import adminEngineerService from '../../../../services/adminEngineerService';
import verificationService from '../../../../services/verificationService';
import DocumentPreviewModal from '../../../../components/documents/DocumentPreviewModal';
import EngineerAdminControls from '../../components/people/EngineerAdminControls';
import RadiusSettingBadge from '../../components/people/RadiusSettingBadge';
import PersonDetail from '../../components/people/PersonDetail';
import { DetailField, Section, FieldGrid, EmailValue, DocThumb } from '../../components/people/detailUi';
import { display, longDate } from '../../utils/detailFormat';
import { formatEngineerServiceLabel } from '../../utils/adminHelpers';
import { Button } from '../ControlCenter/ui';
import { errMsg } from '../ControlCenter/helpers';

const service = {
  approve: adminEngineerService.approveEngineer,
  reject: adminEngineerService.rejectEngineer,
  toggle: adminEngineerService.toggleStatus,
  remove: adminEngineerService.deleteEngineer
};

const EngineerDetail = () => {
  const { engineerId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);
  const [approvingDocType, setApprovingDocType] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const response = await adminEngineerService.getEngineerDetails(engineerId);
      if (!response.success || !response.data?.engineer) throw new Error(response.message);
      const eng = response.data.engineer;
      setData({ ...response.data, engineer: { ...eng, serviceCategory: formatEngineerServiceLabel(eng) } });
    } catch (e) {
      setError(errMsg(e, 'Failed to load engineer details'));
    }
  }, [engineerId]);

  useEffect(() => { load(); }, [load]);

  const engineer = data?.engineer;
  const documentGallery = data?.documentGallery || [];
  const digitalStatuses = data?.digitalStatuses || [];
  const cgpeStatus = data?.cgpeStatus || {};
  const verificationRequest = data?.verificationRequest || null;

  const approveDocument = async (documentType) => {
    try {
      setApprovingDocType(documentType);
      const res = await verificationService.approveDocument(verificationRequest._id, documentType);
      if (!res.success) throw new Error(res.message);
      toast.success(`${String(documentType).replace(/_/g, ' ')} approved`);
      await load();
    } catch (e) {
      toast.error(errMsg(e, 'Failed to approve document'));
    } finally {
      setApprovingDocType(null);
    }
  };

  const openDocumentVerification = () => {
    const params = new URLSearchParams({ ownerId: engineerId });
    if (verificationRequest?._id) params.set('requestId', verificationRequest._id);
    navigate(`/admin/engineers/verifications?${params.toString()}`);
  };

  const renderProfile = () => (
    <div className="space-y-6">
      <FieldGrid>
        <DetailField label="Jobs">{data.stats?.totalJobs || 0}</DetailField>
        <DetailField label="Completed">{data.stats?.completedJobs || 0}</DetailField>
        <DetailField label="Services">{display(engineer.serviceCategory)}</DetailField>
      </FieldGrid>

      {/* Personal */}
      <Section title="Personal Information">
        <FieldGrid>
          <DetailField label="Name">{display(engineer.name)}</DetailField>
          <DetailField label="Email">
            <EmailValue person={engineer} />
          </DetailField>
          <DetailField label="Phone">{display(engineer.phone)}</DetailField>
          <DetailField label="WhatsApp">{display(engineer.whatsappNumber)}</DetailField>
          <DetailField label="Emergency Contact">{display(engineer.emergencyContactNumber)}</DetailField>
          <DetailField label="DOB">{longDate(engineer.dob)}</DetailField>
          <DetailField label="Gender">{display(engineer.gender)}</DetailField>
          <DetailField label="Username">{display(engineer.username)}</DetailField>
          <DetailField label="Registered">{longDate(engineer.createdAt)}</DetailField>
        </FieldGrid>
      </Section>

      {/* Registration / company */}
      <Section title="Registration">
        <FieldGrid>
          <DetailField label="Engineer Type">{display(engineer.engineerType)}</DetailField>
          <DetailField label="Registration Type">{display(engineer.registrationType)}</DetailField>
          <DetailField label="Company Name">{display(engineer.companyDetails?.companyName)}</DetailField>
          <DetailField label="Employee ID">{display(engineer.companyDetails?.employeeId)}</DetailField>
          <DetailField label="Designation">{display(engineer.companyDetails?.designation)}</DetailField>
          <DetailField label="Linked Via Code">{display(engineer.linkedViaCode)}</DetailField>
          <DetailField label="Vendor Approval">{display(engineer.vendorApprovalStatus)}</DetailField>
          <DetailField label="Heard About WBI">{display(engineer.heardAboutWbi)}</DetailField>
          <DetailField label="Referral Code">{display(engineer.referralCode)}</DetailField>
        </FieldGrid>
      </Section>

      <EngineerAdminControls kind="engineers" person={engineer} onSaved={load} />

      {/* Skills & categories */}
      <Section title="Skills & Services">
        <FieldGrid>
          <DetailField label="Primary Category">{display(engineer.primaryCategory || engineer.serviceCategory)}</DetailField>
          <DetailField label="Service Categories">{display(engineer.serviceCategories)}</DetailField>
          <DetailField label="Primary Skill">{display(engineer.primarySkill)}</DetailField>
          <DetailField label="Secondary Skills">{display(engineer.secondarySkills)}</DetailField>
          <DetailField label="Experience Level">{display(engineer.experienceLevel)}</DetailField>
          <DetailField label="Total Experience (Years)">{display(engineer.totalExperienceYears)}</DetailField>
          <DetailField label="Highest Education">{display(engineer.highestEducation)}</DetailField>
          <DetailField label="Field of Study">{display(engineer.fieldOfStudy)}</DetailField>
          <DetailField label="Work Type">{display(engineer.workType || engineer.preferredWorkType)}</DetailField>
          <DetailField label="Availability">{display(engineer.availability)}</DetailField>
          <DetailField label="Can Work Independently">{display(engineer.canWorkIndependently)}</DetailField>
          <DetailField label="Willing To Travel">{display(engineer.willingToTravel)}</DetailField>
          <DetailField label="Emergency Service">{display(engineer.emergencyService)}</DetailField>
        </FieldGrid>
        {Array.isArray(engineer.subServices) && engineer.subServices.length > 0 ? (
          <div className="mt-4">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2">Sub-services</label>
            <div className="flex flex-wrap gap-2">
              {engineer.subServices.map((sub, idx) => (
                <span key={idx} className="text-[11px] bg-blue-50 text-blue-700 px-2 py-1 rounded-full font-semibold">
                  {sub.name || sub}
                  {sub.yearsOfExperience != null ? ` · ${sub.yearsOfExperience}y` : ''}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </Section>

      {/* Kit / tools / media meta */}
      <Section title="Uniform, Tools & Vehicle">
        <FieldGrid>
          <DetailField label="T-shirt Size">{display(engineer.tshirtSize)}</DetailField>
          <DetailField label="Tools Available">{display(engineer.toolsAvailable)}</DetailField>
          <DetailField label="Other Tools">{display(engineer.otherTools)}</DetailField>
          <DetailField label="Own Tools">{display(engineer.workTools?.ownTools)}</DetailField>
          <DetailField label="Has Bike">{display(engineer.hasBike)}</DetailField>
          <DetailField label="Vehicle Available">{display(engineer.workTools?.vehicleAvailable)}</DetailField>
          <DetailField label="Vehicle Type">{display(engineer.workTools?.vehicleType)}</DetailField>
          <DetailField label="Vehicle Number">{display(engineer.vehicleNumber)}</DetailField>
          <DetailField label="Vehicle Verification">{display(engineer.vehicleVerificationStatus)}</DetailField>
        </FieldGrid>
      </Section>

      {/* Address */}
      <Section title="Address & Work Locations">
        <FieldGrid>
          <DetailField label="Address Line 1">{display(engineer.address?.addressLine1 || engineer.address?.fullAddress)}</DetailField>
          <DetailField label="Address Line 2">{display(engineer.address?.addressLine2)}</DetailField>
          <DetailField label="City">{display(engineer.address?.city)}</DetailField>
          <DetailField label="State">{display(engineer.address?.state)}</DetailField>
          <DetailField label="Pincode">{display(engineer.address?.pincode)}</DetailField>
          <DetailField label="Landmark">{display(engineer.address?.landmark)}</DetailField>
          <DetailField label="Primary Area">{display(engineer.workLocations?.primaryArea)}</DetailField>
          <DetailField label="Service Radius (km)">
            <RadiusSettingBadge
              roleType="engineer"
              partnerId={engineer._id || engineerId}
              useDefaultRadius={engineer.workLocations?.useDefaultRadius !== false}
              radiusKm={engineer.workLocations?.serviceRadius}
              onUpdated={load}
            />
          </DetailField>
          <DetailField label="Phone Verified">{display(engineer.isPhoneVerified)}</DetailField>
          <DetailField label="Emergency Call-outs">{display(engineer.emergencyService)}</DetailField>
          <DetailField label="Working Days">{engineer.workingDays?.length ? engineer.workingDays.join(', ') : 'All Days'}</DetailField>
          <DetailField label="Available Cities">{display(engineer.workLocations?.availableCities)}</DetailField>
        </FieldGrid>
      </Section>

      {/* Bank + ID numbers */}
      <Section title="Identity & Bank">
        <FieldGrid>
          <DetailField label="Aadhaar">{display(engineer.aadhar?.number)}</DetailField>
          <DetailField label="PAN">{display(engineer.pan?.number)}</DetailField>
          <DetailField label="CGPE Aadhaar">{display(cgpeStatus?.aadhaar?.status)} {cgpeStatus?.aadhaar?.documentNumberMasked ? `(${cgpeStatus.aadhaar.documentNumberMasked})` : ''}</DetailField>
          <DetailField label="CGPE PAN">{display(cgpeStatus?.pan?.status)} {cgpeStatus?.pan?.documentNumberMasked ? `(${cgpeStatus.pan.documentNumberMasked})` : ''}</DetailField>
          <DetailField label="Account Holder">{display(engineer.bankDetails?.accountHolder)}</DetailField>
          <DetailField label="Account Number">{display(engineer.bankDetails?.accountNumber)}</DetailField>
          <DetailField label="IFSC">{display(engineer.bankDetails?.ifscCode)}</DetailField>
          <DetailField label="Bank Name">{display(engineer.bankDetails?.bankName)}</DetailField>
          <DetailField label="UPI">{display(engineer.bankDetails?.upiId)}</DetailField>
          <DetailField label="Joining Fee Paid">{display(engineer.joiningFeePaid)}</DetailField>
          <DetailField label="Joining Fee Amount">{engineer.joiningFeeFinalAmount || engineer.joiningFeeAmount ? `₹${engineer.joiningFeeFinalAmount || engineer.joiningFeeAmount}` : '—'}</DetailField>
          <DetailField label="Coupon">{display(engineer.couponCode)}</DetailField>
        </FieldGrid>
      </Section>
    </div>
  );

  const renderDocuments = () => (
    <div>
      <div className="flex justify-end mb-3">
        <Button onClick={openDocumentVerification}><FiShield className="w-3.5 h-3.5" /> Open Document Verification</Button>
      </div>

      {verificationRequest ? (
        <div className="mb-3 flex flex-wrap gap-2 text-[11px]">
          <span className="px-2 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold capitalize">
            Verification: {String(verificationRequest.overallStatus || 'pending').replace(/_/g, ' ')}
          </span>
          <span className="px-2 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold capitalize">
            Admin review: {verificationRequest.adminReviewStatus || 'pending'}
          </span>
          <span className="px-2 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold">
            {(verificationRequest.verifiedDocuments || []).length}/{(verificationRequest.requiredDocuments || []).length || '—'} required verified
          </span>
        </div>
      ) : null}

      {digitalStatuses.length > 0 ? (
        <div className="mb-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {digitalStatuses.map((item) => (
            <div key={item.key} className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3">
              <p className="text-xs font-bold text-gray-900 capitalize">{item.label}</p>
              <p className="text-[11px] font-semibold text-emerald-700 mt-1 capitalize">{item.status}</p>
              {item.documentNumberMasked ? (
                <p className="text-sm font-mono text-gray-800 mt-1">{item.documentNumberMasked}</p>
              ) : null}
              <p className="text-[10px] text-gray-500 mt-1">
                {item.note}
                {item.verificationMode ? ` · via ${item.verificationMode}` : ''}
              </p>
            </div>
          ))}
        </div>
      ) : null}

      {documentGallery.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {documentGallery.map((doc) => (
            <DocThumb
              key={doc.key || `${doc.documentType}_${doc.side}_${doc.url}`}
              label={doc.label || String(doc.documentType || 'Document').replace(/_/g, ' ')}
              url={doc.url}
              status={doc.status}
              onPreview={setPreview}
              approving={approvingDocType === doc.documentType}
              onApprove={verificationRequest?._id && doc.documentType && !['intro_video', 'rc'].includes(doc.documentType)
                ? () => approveDocument(doc.documentType)
                : undefined}
            />
          ))}
        </div>
      ) : (
        <p className="text-sm text-gray-500 text-center py-6 border border-dashed border-gray-200 rounded-xl">
          {digitalStatuses.length
            ? 'No physical document images uploaded. Digital KYC status is shown above.'
            : 'No documents found yet. Refresh the page if KYC was done at signup.'}
        </p>
      )}
      <p className="mt-3 text-[11px] text-gray-400">
        Use <span className="font-semibold text-gray-600">Open Document Verification</span> for full-screen review, reject / re-upload, and CGPE status.
      </p>
    </div>
  );

  return (
    <>
      <PersonDetail kind="engineers" id={engineerId} person={engineer} error={error} reload={load} service={service}
        renderProfile={renderProfile} renderDocuments={renderDocuments} />
      <DocumentPreviewModal open={Boolean(preview?.url)} url={preview?.url} title={preview?.title || 'Document'} onClose={() => setPreview(null)} />
    </>
  );
};

export default EngineerDetail;
