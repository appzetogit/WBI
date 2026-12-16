/**
 * Vendor self-serve service request + admin approval lifecycle.
 * In-memory MongoDB only (never touches .env database).
 *
 *   node tests/testVendorServiceRequestApproval.js
 */
const assert = require('assert');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const call = (handler, { user, userRole = 'VENDOR', params = {}, body = {}, query = {} }) =>
  new Promise((resolve, reject) => {
    const res = {
      statusCode: 200,
      status(code) { this.statusCode = code; return this; },
      json(payload) { resolve({ status: this.statusCode, body: payload }); return this; }
    };
    Promise.resolve(
      handler({ user, userId: user?._id, userRole, params, body, query, app: { get: () => null } }, res)
    ).catch(reject);
  });

async function run() {
  const mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri();
  await mongoose.connect(process.env.MONGODB_URI);

  const Vendor = require('../models/Vendor');
  const Admin = require('../models/Admin');
  const Engineer = require('../models/Engineer');
  const ServiceConfig = require('../models/ServiceConfig');
  const VendorServiceCoverage = require('../models/VendorServiceCoverage');
  const ctrl = require('../controllers/vendorControllers/vendorManagementController');
  const adminSvcCtrl = require('../controllers/vendorControllers/vendorConfigController');
  const { findEligibleVendors } = require('../services/jobRouting.service');
  const { findEligibleVendorIds } = require('../utils/createOpportunityFromEnquiry');

  await ServiceConfig.create([
    {
      categoryCode: 'C06',
      categoryName: 'Home Appliances',
      isActive: true,
      status: 'active',
      requiredSkills: ['Appliance Repair'],
      subCategories: [{ subCatCode: 'C06-01', subCatName: 'AC Repair', isActive: true }]
    },
    {
      categoryCode: 'C12',
      categoryName: 'Electrical Services',
      isActive: true,
      status: 'active',
      requiredSkills: ['Electrician'],
      subCategories: [
        { subCatCode: 'C12-01', subCatName: 'Switchboard Repair', isActive: true },
        { subCatCode: 'C12-02', subCatName: 'Wiring Installation', isActive: true }
      ]
    },
    {
      categoryCode: 'C05',
      categoryName: 'Plumbing',
      isActive: true,
      status: 'active',
      subCategories: [{ subCatCode: 'C05-01', subCatName: 'Pipe Leak', isActive: true }]
    }
  ]);

  const admin = await Admin.create({
    name: 'Admin User', email: 'admin@svc.test', phone: '9000000100', password: 'Test@12345', role: 'admin'
  });

  const vendor = await Vendor.create({
    name: 'Test Vendor',
    businessName: 'Test Vendor Co',
    email: 'v1@svc.test',
    phone: '9000000101',
    password: 'Test@12345',
    approvalStatus: 'approved',
    isActive: true,
    approvedServices: [{ categoryCode: 'C06', categoryName: 'Home Appliances', status: 'active' }],
    categories: ['C06'],
    service: ['Home Appliances']
  });

  const otherVendor = await Vendor.create({
    name: 'Other Vendor',
    businessName: 'Other Vendor Co',
    email: 'v2@svc.test',
    phone: '9000000102',
    password: 'Test@12345',
    approvalStatus: 'approved',
    isActive: true
  });

  await Engineer.create({
    name: 'Skilled Eng',
    email: 'eng@svc.test',
    phone: '9000000103',
    password: 'Test@12345',
    role: 'engineer',
    roleType: 'Engineer',
    engineerType: 'vendor_engineer',
    approvalStatus: 'approved',
    isActive: true,
    vendorId: vendor._id,
    vendorApprovalStatus: 'approved',
    status: 'ONLINE',
    serviceCategories: ['C12', 'Electrical Services'],
    secondarySkills: ['Electrician', 'Switchboard Repair']
  });

  const vid = String(vendor._id);

  // 1. Vendor reads catalog
  const cat1 = await call(ctrl.serviceCatalog, { user: vendor, params: { vendorId: vid } });
  assert.strictEqual(cat1.status, 200);
  const c06 = cat1.body.data.find((x) => x.serviceKey === 'C06');
  const c12 = cat1.body.data.find((x) => x.serviceKey === 'C12');
  assert.strictEqual(c06.yourStatus, 'active');
  assert.strictEqual(c12.yourStatus, null);
  assert.strictEqual(c12.subServices.length, 2);

  // 2. Cross-vendor isolation
  const cross = await call(ctrl.requestService, {
    user: otherVendor,
    params: { vendorId: vid },
    body: { serviceKey: 'C12' }
  });
  assert.strictEqual(cross.status, 403);

  // 3. Invalid sub-service rejected; valid request saved as pending without touching legacy categories
  const badSub = await call(ctrl.requestService, {
    user: vendor,
    params: { vendorId: vid },
    body: { serviceKey: 'C12', subServices: ['Not A Real Sub'] }
  });
  assert.strictEqual(badSub.status, 400);

  const req1 = await call(ctrl.requestService, {
    user: vendor,
    params: { vendorId: vid },
    body: { serviceKey: 'C12', subServices: ['C12-01'] }
  });
  assert.strictEqual(req1.status, 201);
  assert.strictEqual(req1.body.data.status, 'pending');
  assert.deepStrictEqual(req1.body.data.subServices, ['Switchboard Repair']);

  const vAfterReq = await Vendor.findById(vid).lean();
  assert.deepStrictEqual(vAfterReq.categories, ['C06']);

  // Cannot request already-active service
  const dupActive = await call(ctrl.requestService, {
    user: vendor,
    params: { vendorId: vid },
    body: { serviceKey: 'C06' }
  });
  assert.strictEqual(dupActive.status, 400);

  // 4. Even with coverage & skilled engineer, pending C12 must NOT be marked ready or routed jobs
  await VendorServiceCoverage.create({
    vendorId: vendor._id,
    serviceKey: 'C12',
    serviceName: 'Electrical Services',
    coverageCities: ['indore'],
    coveragePincodes: ['452001'],
    active: true
  });

  const mySvcsPending = await call(ctrl.myServices, { user: vendor, params: { vendorId: vid } });
  const c12Row = mySvcsPending.body.data.find((s) => s.serviceKey === 'C12');
  assert.strictEqual(c12Row.status, 'pending');
  assert.strictEqual(c12Row.readiness, 'incomplete');
  assert.ok(c12Row.issues.includes('Waiting for WBI approval'));

  const routingPending = await findEligibleVendors({
    service: 'Electrical Services',
    serviceKey: 'C12',
    city: 'Indore',
    pincode: '452001'
  });
  assert.strictEqual(routingPending.vendors.length, 0);
  assert.ok(routingPending.rejected.some((r) => /pending WBI approval/i.test(r.reasons.join(' '))));
  const oppEligiblePending = await findEligibleVendorIds('C12');
  assert.ok(!oppEligiblePending.some((id) => String(id) === vid), 'pending self-request must not match opportunities');

  // 5. Vendor updates sub-services on pending request
  const reqUpdate = await call(ctrl.requestService, {
    user: vendor,
    params: { vendorId: vid },
    body: { serviceKey: 'C12', subServices: ['Switchboard Repair', 'Wiring Installation'] }
  });
  assert.strictEqual(reqUpdate.status, 201);
  assert.strictEqual(reqUpdate.body.data.subServices.length, 2);

  // 6. Vendor submits and withdraws C05 request; cannot withdraw active C06
  await call(ctrl.requestService, { user: vendor, params: { vendorId: vid }, body: { serviceKey: 'C05' } });
  const withdrawC05 = await call(ctrl.withdrawServiceRequest, {
    user: vendor,
    params: { vendorId: vid, serviceKey: 'C05' }
  });
  assert.strictEqual(withdrawC05.status, 200);
  const withdrawC06 = await call(ctrl.withdrawServiceRequest, {
    user: vendor,
    params: { vendorId: vid, serviceKey: 'C06' }
  });
  assert.strictEqual(withdrawC06.status, 400);

  // 7. Admin rejects a pending C05 request
  await call(ctrl.requestService, { user: vendor, params: { vendorId: vid }, body: { serviceKey: 'C05' } });
  const rej = await call(adminSvcCtrl.rejectVendorService, {
    user: admin,
    userRole: 'ADMIN',
    params: { id: vid },
    body: { categoryCode: 'C05', reason: 'Not needed yet' }
  });
  assert.strictEqual(rej.status, 200);
  assert.ok(!rej.body.data.some((s) => s.categoryCode === 'C05'));

  // 8. Admin approves C12 -> becomes active, legacy categories synced, routing now succeeds
  const appC12 = await call(adminSvcCtrl.approveVendorService, {
    user: admin,
    userRole: 'ADMIN',
    params: { id: vid },
    body: { categoryCode: 'C12' }
  });
  assert.strictEqual(appC12.status, 200);
  const vAfterApprove = await Vendor.findById(vid).lean();
  const c12Entry = vAfterApprove.approvedServices.find((s) => s.categoryCode === 'C12');
  assert.strictEqual(c12Entry.status, 'active');
  assert.strictEqual(String(c12Entry.approvedBy), String(admin._id));
  assert.deepStrictEqual(c12Entry.subServices, ['Switchboard Repair', 'Wiring Installation']);
  assert.ok(vAfterApprove.categories.includes('C12'));

  const routingActive = await findEligibleVendors({
    service: 'Electrical Services',
    serviceKey: 'C12',
    city: 'Indore',
    pincode: '452001'
  });
  assert.strictEqual(routingActive.vendors.length, 1);
  const oppEligibleActive = await findEligibleVendorIds('C12');
  assert.ok(oppEligibleActive.some((id) => String(id) === vid), 'approved service should match opportunities');

  // 9. Admin suspends C12 -> vendor blocked from re-requesting, removed from categories & routing
  const suspC12 = await call(adminSvcCtrl.suspendVendorService, {
    user: admin,
    userRole: 'ADMIN',
    params: { id: vid, code: 'C12' },
    body: { reason: 'Quality hold' }
  });
  assert.strictEqual(suspC12.status, 200);
  const vAfterSusp = await Vendor.findById(vid).lean();
  assert.ok(!vAfterSusp.categories.includes('C12'));
  const oppEligibleSusp = await findEligibleVendorIds('C12');
  assert.ok(!oppEligibleSusp.some((id) => String(id) === vid), 'suspended service must not match opportunities');
  const reReqSusp = await call(ctrl.requestService, {
    user: vendor,
    params: { vendorId: vid },
    body: { serviceKey: 'C12' }
  });
  assert.strictEqual(reReqSusp.status, 403);

  console.log('ALL PASSED: vendor service request + admin approval flow verified');
  await mongoose.disconnect();
  await mongod.stop();
  process.exit(0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
