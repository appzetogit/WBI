const assert = require('assert');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const fs = require('fs');
const path = require('path');

// Register all models
const modelsDir = path.join(__dirname, '../models');
fs.readdirSync(modelsDir).forEach((file) => {
  if (file.endsWith('.js')) require(path.join(modelsDir, file));
});

// Mock sockets before requiring orchestrator/response services
const sockets = require('../sockets');
const emitted = [];
sockets.getIO = () => ({
  to: (room) => ({
    emit: (event, payload) => {
      emitted.push({ room, event, payload });
    }
  })
});

const Booking = require('../models/Booking');
const BookingAssignmentConfig = require('../models/BookingAssignmentConfig');
const WorkerAssignmentAttempt = require('../models/WorkerAssignmentAttempt');
const Engineer = require('../models/Engineer');
const Vendor = require('../models/Vendor');
const Worker = require('../models/Worker');
const orchestrator = require('../services/bookingDispatchOrchestrator');
const offerResponse = require('../services/bookingOfferResponse.service');

const LAT = 22.7196;
const LNG = 75.8577;

const createBookingDoc = async (serviceId, serviceName, extra = {}) => {
  return Booking.create({
    userId: new mongoose.Types.ObjectId(),
    serviceId,
    bookingNumber: `TEST-DISP-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    serviceName,
    serviceCategory: serviceName,
    basePrice: 499,
    finalAmount: 499,
    status: 'pending',
    address: {
      addressLine1: 'Vijay Nagar',
      city: 'Indore',
      state: 'MP',
      pincode: '452010',
      lat: LAT,
      lng: LNG
    },
    scheduledDate: new Date(),
    scheduledTime: '11:00 AM',
    timeSlot: {
      start: '11:00 AM',
      end: '12:00 PM',
      date: new Date().toISOString(),
      time: '11:00 AM'
    },
    ...extra
  });
};

async function run() {
  let mongod;
  try {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    mongoose.set('strictPopulate', false);

    const acServiceId = new mongoose.Types.ObjectId();
    const plumbingServiceId = new mongoose.Types.ObjectId();

    // Seed Independent Engineers (strictly different services)
    const engAC1 = await Engineer.create({
      name: 'AC Engineer One',
      phone: '9000000001',
      engineerType: 'freelancer',
      vendorId: null,
      approvalStatus: 'approved',
      isActive: true,
      status: 'ONLINE',
      serviceCategories: ['AC Repair'],
      location: { lat: LAT + 0.001, lng: LNG + 0.001 },
      geoLocation: { type: 'Point', coordinates: [LNG + 0.001, LAT + 0.001] }
    });
    const engAC2 = await Engineer.create({
      name: 'AC Engineer Two',
      phone: '9000000002',
      engineerType: 'freelancer',
      vendorId: null,
      approvalStatus: 'approved',
      isActive: true,
      status: 'ONLINE',
      serviceCategories: ['AC Repair'],
      location: { lat: LAT + 0.01, lng: LNG + 0.01 },
      geoLocation: { type: 'Point', coordinates: [LNG + 0.01, LAT + 0.01] }
    });

    // Seed Vendor + approved vendor_engineer under it
    const vendor1 = await Vendor.create({
      name: 'Alpha Cooling Services',
      businessName: 'Alpha Cooling Services',
      phone: '9000000010',
      approvalStatus: 'approved',
      isActive: true,
      isOnline: true,
      availability: 'AVAILABLE',
      service: ['AC Repair'],
      categories: ['AC Repair'],
      location: { lat: LAT + 0.005, lng: LNG + 0.005 },
      geoLocation: { type: 'Point', coordinates: [LNG + 0.005, LAT + 0.005] }
    });
    await Engineer.create({
      name: 'Vendor Staff Engineer',
      phone: '9000000011',
      engineerType: 'vendor_engineer',
      vendorId: vendor1._id,
      vendorApprovalStatus: 'approved',
      approvalStatus: 'approved',
      isActive: true,
      status: 'ONLINE',
      serviceCategories: ['AC Repair'],
      location: { lat: LAT + 0.005, lng: LNG + 0.005 },
      geoLocation: { type: 'Point', coordinates: [LNG + 0.005, LAT + 0.005] }
    });

    // Seed Field Workers
    const worker1 = await Worker.create({
      name: 'Field Worker 1',
      phone: '9000000021',
      approvalStatus: 'approved',
      isActive: true,
      status: 'ONLINE',
      serviceCategories: ['Plumbing'],
      location: { type: 'Point', coordinates: [LNG + 0.002, LAT + 0.002] },
      address: { city: 'Indore', lat: LAT + 0.002, lng: LNG + 0.002 }
    });
    const worker2 = await Worker.create({
      name: 'Field Worker 2',
      phone: '9000000022',
      approvalStatus: 'approved',
      isActive: true,
      status: 'ONLINE',
      serviceCategories: ['Plumbing'],
      location: { type: 'Point', coordinates: [LNG + 0.003, LAT + 0.003] },
      address: { city: 'Indore', lat: LAT + 0.003, lng: LNG + 0.003 }
    });

    // ─── Scenario 1: Engineer-only ON, no matching engineer -> goes to Admin ───
    await BookingAssignmentConfig.create({
      serviceId: null,
      autoAssignEnabled: true,
      adminApprovalRequired: false,
      priorityOrder: ['independentEngineer', 'vendor', 'worker'],
      pools: {
        independentEngineer: { enabled: true, deliveryMode: 'one_at_a_time', responseTimeoutSec: 30, maxCandidates: 5, strictServiceMatch: true },
        vendor: { enabled: false },
        worker: { enabled: false }
      },
      fallbackOnNoMatch: 'admin_queue',
      fallbackOnAllRejected: 'admin_queue'
    });

    const b1 = await createBookingDoc(plumbingServiceId, 'Plumbing');
    const r1 = await orchestrator.startDispatch(b1._id);
    assert.strictEqual(r1.status, 'admin_action_required', 'No matching engineer should route directly to Admin');
    const b1Fresh = await Booking.findById(b1._id);
    assert.strictEqual(b1Fresh.status, 'admin_action_required');
    assert.ok(b1Fresh.dispatchStopReason.includes('Independent Engineer'));
    console.log('✓ Scenario 1 passed: Engineer-only with no match routes to Admin');

    // ─── Scenario 2: Engineer-only ON, matching engineer exists -> One-at-a-Time + accept ───
    emitted.length = 0;
    const b2 = await createBookingDoc(acServiceId, 'AC Repair');
    const r2 = await orchestrator.startDispatch(b2._id);
    assert.strictEqual(r2.poolType, 'independentEngineer');
    assert.strictEqual(r2.deliveryMode, 'one_at_a_time');
    assert.strictEqual(r2.dispatchedCount, 1, 'One-at-a-Time must notify only 1 engineer');

    const engRequests = emitted.filter((e) => e.event === 'engineer:newBookingRequest');
    assert.strictEqual(engRequests.length, 1);
    assert.strictEqual(engRequests[0].room, `engineer:${engAC1._id}`);

    const acc2 = await offerResponse.acceptOffer({
      bookingId: b2._id,
      actorRole: 'engineer',
      actorId: engAC1._id,
      offerId: r2.offerId
    });
    assert.strictEqual(acc2.ok, true);
    assert.strictEqual(String(acc2.booking.engineerId), String(engAC1._id));
    assert.strictEqual(acc2.booking.assignedRole, 'engineer');
    assert.strictEqual(acc2.booking.status, 'worker_assigned');
    console.log('✓ Scenario 2 passed: Independent Engineer One-at-a-Time accept works');

    // ─── Scenario 3: Cascade Independent Engineer (#1 reject -> #2 reject) -> Vendor accepts ───
    await BookingAssignmentConfig.updateOne(
      { serviceId: null },
      {
        $set: {
          'pools.vendor.enabled': true,
          'pools.vendor.deliveryMode': 'one_at_a_time',
          'pools.vendor.requireAvailableVendorEngineer': true
        }
      }
    );

    const b3 = await createBookingDoc(acServiceId, 'AC Repair');
    const r3 = await orchestrator.startDispatch(b3._id);
    assert.strictEqual(r3.targetRole, 'engineer');

    // Engineer 1 rejects -> Engineer 2 must get the next One-at-a-Time offer
    await offerResponse.rejectOffer({ bookingId: b3._id, actorRole: 'engineer', actorId: engAC1._id, offerId: r3.offerId });
    let b3Mid = await Booking.findById(b3._id);
    assert.strictEqual(b3Mid.currentOffer.targetRole, 'engineer');
    assert.strictEqual(String(b3Mid.currentOffer.targetIds[0]), String(engAC2._id));

    // Engineer 2 rejects -> must cascade to Vendor pool!
    await offerResponse.rejectOffer({
      bookingId: b3._id,
      actorRole: 'engineer',
      actorId: engAC2._id,
      offerId: b3Mid.currentOffer.offerId
    });
    b3Mid = await Booking.findById(b3._id);
    assert.strictEqual(b3Mid.currentOffer.targetRole, 'vendor');
    assert.strictEqual(String(b3Mid.currentOffer.targetIds[0]), String(vendor1._id));

    const vendorAcc = await offerResponse.acceptOffer({
      bookingId: b3._id,
      actorRole: 'vendor',
      actorId: vendor1._id,
      offerId: b3Mid.currentOffer.offerId
    });
    assert.strictEqual(vendorAcc.ok, true);
    assert.strictEqual(vendorAcc.booking.status, 'confirmed');
    assert.strictEqual(String(vendorAcc.booking.vendorId), String(vendor1._id));
    console.log('✓ Scenario 3 passed: Sequential cascade Engineer -> Engineer -> Vendor works');

    // ─── Scenario 4: Per-Service Override (Plumbing -> Worker Broadcast) + Concurrent Double Accept ───
    await BookingAssignmentConfig.create({
      serviceId: plumbingServiceId,
      autoAssignEnabled: true,
      priorityOrder: ['worker'],
      pools: {
        independentEngineer: { enabled: false },
        vendor: { enabled: false },
        worker: { enabled: true, deliveryMode: 'broadcast', responseTimeoutSec: 30, maxCandidates: 5, strictServiceMatch: true }
      }
    });

    const effPlumbing = await BookingAssignmentConfig.getEffectiveConfig(plumbingServiceId);
    assert.strictEqual(effPlumbing.pools.worker.enabled, true);
    assert.strictEqual(effPlumbing.pools.independentEngineer.enabled, false);

    const b4 = await createBookingDoc(plumbingServiceId, 'Plumbing');
    const r4 = await orchestrator.startDispatch(b4._id);
    assert.strictEqual(r4.deliveryMode, 'broadcast');
    assert.strictEqual(r4.dispatchedCount, 2);

    const [wRes1, wRes2] = await Promise.all([
      offerResponse.acceptOffer({ bookingId: b4._id, actorRole: 'worker', actorId: worker1._id, offerId: r4.offerId }),
      offerResponse.acceptOffer({ bookingId: b4._id, actorRole: 'worker', actorId: worker2._id, offerId: r4.offerId })
    ]);
    const wins = [wRes1, wRes2].filter((r) => r.ok);
    const losses = [wRes1, wRes2].filter((r) => !r.ok);
    assert.strictEqual(wins.length, 1, 'Exactly one worker must win concurrent accept');
    assert.strictEqual(losses.length, 1, 'Exactly one worker must lose concurrent accept');
    assert.strictEqual(losses[0].statusCode, 400);
    console.log('✓ Scenario 4 passed: Per-service override + atomic broadcast double-accept lock');

    // ─── Scenario 5: Master autoAssignEnabled = false -> straight to Admin ───
    await BookingAssignmentConfig.updateOne({ serviceId: null }, { $set: { autoAssignEnabled: false } });
    const b5 = await createBookingDoc(acServiceId, 'AC Repair');
    const r5 = await orchestrator.startDispatch(b5._id);
    assert.strictEqual(r5.status, 'admin_action_required');
    const attemptsForB5 = await WorkerAssignmentAttempt.countDocuments({ bookingId: b5._id });
    assert.strictEqual(attemptsForB5, 0, 'No offers should be sent when autoAssignEnabled is false');
    console.log('✓ Scenario 5 passed: Master Auto-Dispatch OFF sends directly to Admin');

    // ─── Scenario 6: Manual overridePolicy persists across reject + specificTarget reject -> Admin ───
    const b6 = await createBookingDoc(acServiceId, 'AC Repair');
    const r6 = await orchestrator.startDispatch(b6._id, {
      onlyPools: ['independentEngineer'],
      priorityOrder: ['independentEngineer'],
      deliveryMode: 'one_at_a_time',
      bypassAdminGate: true
    });
    assert.strictEqual(r6.targetRole, 'engineer');
    // Engineer 1 rejects -> must stay on independentEngineer (NOT revert to saved DB autoAssignEnabled=false)
    await offerResponse.rejectOffer({ bookingId: b6._id, actorRole: 'engineer', actorId: engAC1._id, offerId: r6.offerId });
    let b6Fresh = await Booking.findById(b6._id);
    assert.strictEqual(b6Fresh.currentOffer.targetRole, 'engineer');
    assert.strictEqual(String(b6Fresh.currentOffer.targetIds[0]), String(engAC2._id));
    // Engineer 2 rejects -> onlyPools=['independentEngineer'] exhausted -> must route to Admin (NOT vendor!)
    await offerResponse.rejectOffer({ bookingId: b6._id, actorRole: 'engineer', actorId: engAC2._id, offerId: b6Fresh.currentOffer.offerId });
    b6Fresh = await Booking.findById(b6._id);
    assert.strictEqual(b6Fresh.status, 'admin_action_required');

    // Specific target reject -> straight to Admin
    const b7 = await createBookingDoc(acServiceId, 'AC Repair');
    const r7 = await orchestrator.startDispatch(b7._id, {
      specificTarget: { targetRole: 'engineer', targetId: engAC1._id },
      bypassAdminGate: true
    });
    await offerResponse.rejectOffer({ bookingId: b7._id, actorRole: 'engineer', actorId: engAC1._id, offerId: r7.offerId });
    const b7Fresh = await Booking.findById(b7._id);
    assert.strictEqual(b7Fresh.status, 'admin_action_required');
    console.log('✓ Scenario 6 passed: Manual overridePolicy persistence & specificTarget fallback to Admin');

    // ─── Scenario 7: Short service name ('AC') does NOT falsely match ('Backyard Cleaning') ───
    await Engineer.create({
      name: 'Short AC Engineer',
      phone: '9000000099',
      engineerType: 'freelancer',
      vendorId: null,
      approvalStatus: 'approved',
      isActive: true,
      status: 'ONLINE',
      serviceCategories: ['AC'],
      location: { lat: LAT + 0.001, lng: LNG + 0.001 },
      geoLocation: { type: 'Point', coordinates: [LNG + 0.001, LAT + 0.001] }
    });
    const b8 = await createBookingDoc(new mongoose.Types.ObjectId(), 'Backyard Cleaning');
    const r8 = await orchestrator.startDispatch(b8._id, {
      onlyPools: ['independentEngineer'],
      priorityOrder: ['independentEngineer'],
      bypassAdminGate: true
    });
    assert.strictEqual(r8.status, 'admin_action_required', 'Short AC category must not match Backyard Cleaning');
    console.log('✓ Scenario 7 passed: Word-boundary service matching prevents false short-substring matches');

    // ─── Scenario 8: Custom Radius cap vs Platform Default + non-overwrite ───
    const BookingEligibility = require('../services/bookingEligibility.service');
    // Engineer ~15km north (0.135 deg lat ~ 15km)
    const engFarCustom = await Engineer.create({
      name: 'Custom 5km Engineer',
      phone: '9000000101',
      engineerType: 'freelancer',
      vendorId: null,
      approvalStatus: 'approved',
      isActive: true,
      status: 'ONLINE',
      serviceCategories: ['AC Repair'],
      workLocations: { useDefaultRadius: false, serviceRadius: 5 },
      location: { lat: LAT + 0.135, lng: LNG },
      geoLocation: { type: 'Point', coordinates: [LNG, LAT + 0.135] }
    });
    const engFarDefault = await Engineer.create({
      name: 'Default Radius Engineer',
      phone: '9000000102',
      engineerType: 'freelancer',
      vendorId: null,
      approvalStatus: 'approved',
      isActive: true,
      status: 'ONLINE',
      serviceCategories: ['AC Repair'],
      workLocations: { useDefaultRadius: true, serviceRadius: 10 },
      location: { lat: LAT + 0.135, lng: LNG },
      geoLocation: { type: 'Point', coordinates: [LNG, LAT + 0.135] }
    });
    const farEligible = await BookingEligibility.findEligibleEngineers(
      b2,
      { strictServiceMatch: true, matchLevel: 'category', requireOnline: true, excludeBusy: false },
      50,
      [],
      { engineerType: 'freelancer' }
    );
    const farIds = farEligible.map((e) => String(e._id));
    assert.ok(!farIds.includes(String(engFarCustom._id)), 'Custom 5km engineer must NOT match 15km away');
    assert.ok(farIds.includes(String(engFarDefault._id)), 'Default radius engineer MUST match within 50km');

    const vCustom = await Vendor.create({
      name: 'Custom Vendor',
      phone: '9000000103',
      approvalStatus: 'approved',
      settings: { useDefaultRadius: false, serviceRange: 7 },
      serviceRadiusKm: 7
    });
    const vDefault = await Vendor.create({
      name: 'Default Vendor',
      phone: '9000000104',
      approvalStatus: 'approved',
      settings: { useDefaultRadius: true, serviceRange: 10 },
      serviceRadiusKm: 10
    });
    await Vendor.updateMany(
      { 'settings.useDefaultRadius': { $ne: false } },
      { $set: { 'settings.serviceRange': 25, serviceRadiusKm: 25 } }
    );
    const vCustomAfter = await Vendor.findById(vCustom._id).lean();
    const vDefaultAfter = await Vendor.findById(vDefault._id).lean();
    assert.strictEqual(vCustomAfter.settings.serviceRange, 7, 'Custom vendor radius must not be overwritten');
    assert.strictEqual(vDefaultAfter.settings.serviceRange, 25, 'Default vendor radius should update to 25km');
    console.log('✓ Scenario 8 passed: Custom radius cap & non-overwrite default logic work');

    // ─── Scenario 9: Partner Phone OTP send + verify proof token ───
    const partnerOtp = require('../services/partnerPhoneOtp.service');
    const otpSend = await partnerOtp.sendPartnerPhoneOtp({ phone: '9876543210', roleType: 'engineer' });
    assert.strictEqual(otpSend.ok, true);
    assert.ok(otpSend.devOtp, 'Dev OTP should be generated in non-production test');
    const otpVerify = await partnerOtp.verifyPartnerPhoneOtp({ phone: '9876543210', otp: otpSend.devOtp });
    assert.strictEqual(otpVerify.ok, true);
    assert.ok(partnerOtp.verifyPhoneProofToken('9876543210', otpVerify.phoneVerificationToken));
    assert.ok(!partnerOtp.verifyPhoneProofToken('9876543211', otpVerify.phoneVerificationToken), 'Proof token must reject mismatched phone');
    console.log('✓ Scenario 9 passed: Phone OTP verification proof token works');

    console.log('\nALL BOOKING DISPATCH POLICY TESTS PASSED!');
  } finally {
    await mongoose.disconnect().catch(() => {});
    if (mongod) await mongod.stop().catch(() => {});
  }
  process.exit(0);
}

run().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
