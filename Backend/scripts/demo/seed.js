/**
 * Fill the LOCAL demo database: catalog copied (read-only) from the database in
 * Backend/.env, plus one account per role. No customer, partner or booking data
 * is copied. Run through `npm run demo`, not directly.
 */
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { MongoClient } = require('mongodb');

const M = (name) => require(`../../models/${name}`);

const PASSWORD = '123456';
const CITY = { name: 'Indore', lat: 22.7196, lng: 75.8577, pincode: '452010' };
const point = (offset = 0) => ({ type: 'Point', coordinates: [CITY.lng + offset, CITY.lat + offset] });

const CATALOG = [
  'categories', 'brands', 'services', 'servicecategories', 'subservices', 'userservices',
  'servicebrands', 'serviceissues', 'servicepackages', 'servicepricingrules',
  'onetimeservices', 'onetimesubservices', 'serviceconfigs', 'timeslotconfigs',
  'banners', 'homecontents', 'homesections', 'cmscontents', 'trustvideos', 'plans',
  'settings', 'cities', 'locationmasters', 'formconfigs', 'formschemas',
  'verificationconfigs', 'documentrules', 'dashboardconfigurations',
  'workerdocumentconfigs', 'workerregistrationconfigs', 'engineerregistrationconfigs',
  'vendorregistrationconfigs', 'registrationtemplates', 'bookingassignmentconfigs',
  'paymentmethodconfigs', 'supportmoduleconfigs', 'vendorsettingsmoduleconfigs',
  'b2bplatformconfigs', 'b2bonboardingconfigs'
];

async function copyCatalog(db) {
  const envFile = path.join(__dirname, '../../.env');
  const sourceUri = fs.existsSync(envFile) && dotenv.parse(fs.readFileSync(envFile)).MONGODB_URI;
  if (!sourceUri) throw new Error('MONGODB_URI not found in Backend/.env (needed to copy the catalog)');

  const source = new MongoClient(sourceUri);
  await source.connect();
  try {
    for (const name of CATALOG) {
      const docs = await source.db().collection(name).find({}).toArray();
      if (!docs.length) continue;
      await db.collection(name).deleteMany({});
      await db.collection(name).insertMany(docs, { ordered: false });
    }
  } finally {
    await source.close();
  }
}

async function seed() {
  const uri = process.env.MONGODB_URI || '';
  if (!uri.startsWith('mongodb://127.0.0.1:')) {
    throw new Error('Demo seed only writes to a local database');
  }
  await mongoose.connect(uri, { autoIndex: false });
  const db = mongoose.connection.db;
  await db.dropDatabase();

  console.log('[demo] Copying catalog…');
  await copyCatalog(db);

  // Only the indexes matching and routing depend on; the server builds the rest
  for (const name of ['User', 'Worker', 'Engineer', 'Vendor', 'Booking', 'B2BJob', 'JobAssignment', 'VendorServiceCoverage']) {
    await M(name).createIndexes();
  }

  console.log('[demo] Creating accounts…');
  const categories = await M('Category').find({}).select('title').lean();
  const skills = [...new Set(['AC Repair', 'AC Service', ...categories.map((c) => c.title)])];
  const oneTimeIds = (await M('OneTimeService').find({}).select('_id').lean()).map((s) => s._id);

  await M('User').create({
    name: 'Demo Customer', phone: '9000000001', email: 'customer@demo.wbi.test',
    isActive: true, isPhoneVerified: true,
    addresses: [{
      type: 'home', addressLine1: '12 Scheme 54, Vijay Nagar', city: CITY.name,
      state: 'Madhya Pradesh', pincode: CITY.pincode, isDefault: true
    }]
  });

  await M('Worker').create({
    name: 'Demo Worker', phone: '9000000005', email: 'worker@demo.wbi.test', password: PASSWORD,
    approvalStatus: 'approved', verificationStatus: 'verified', status: 'ONLINE', isActive: true,
    serviceCategories: skills, approvedOneTimeServices: oneTimeIds,
    location: point(), address: { city: CITY.name, lat: CITY.lat, lng: CITY.lng }
  });

  // B2B: the company, its wallet and a price for the demo service
  const { resolveServiceKey } = require('../../services/jobRouting.service');
  let { serviceKey } = await resolveServiceKey({ service: 'AC Repair' });
  if (!serviceKey) {
    serviceKey = 'AC_REPAIR';
    await M('ServiceConfig').create({
      categoryCode: serviceKey, categoryName: 'AC Repair', requiredSkills: ['AC Repair'],
      isActive: true, status: 'active'
    });
  }

  const vendor = await M('Vendor').create({
    name: 'Demo Vendor', businessName: 'Demo Cooling Services', email: 'vendor@demo.wbi.test',
    phone: '9000000003', password: PASSWORD, isPhoneVerified: true,
    approvalStatus: 'approved', isActive: true, workingCities: [CITY.name],
    approvedServices: [{ categoryCode: serviceKey, categoryName: 'AC Repair', status: 'active' }],
    geoLocation: point(0.005)
  });

  await M('VendorServiceCoverage').create({
    vendorId: vendor._id, serviceKey, serviceName: 'AC Repair',
    coverageCities: [CITY.name],
    coveragePincodes: Array.from({ length: 10 }, (_, i) => String(452001 + i))
  });

  await M('Engineer').create({
    name: 'Demo Engineer', phone: '9000000002', email: 'engineer@demo.wbi.test', password: PASSWORD,
    roleType: 'Engineer', approvalStatus: 'approved', verificationStatus: 'approved',
    isActive: true, status: 'ONLINE', engineerType: 'vendor_engineer',
    vendorId: vendor._id, vendorApprovalStatus: 'approved',
    serviceCategories: ['AC Repair'], primarySkill: 'AC Repair',
    address: { city: CITY.name }, geoLocation: point(0.01)
  });

  const company = await M('B2BCompany').create({
    companyName: 'Demo Retail Pvt Ltd', gstNumber: '23ABCDE1234F1Z5', panNumber: 'ABCDE1234F',
    tanNumber: 'BPLE12345A', companyAddress: 'MG Road, Indore', billingAddress: 'MG Road, Indore',
    authorizedPerson: {
      name: 'Demo Manager', designation: 'Head', email: 'manager@demo.wbi.test', phone: '9000000006'
    },
    email: 'b2b@demo.wbi.test', phone: '9000000004',
    passwordHash: await bcrypt.hash(PASSWORD, 10),
    verificationStatus: 'approved', accountStatus: 'ACTIVE', isActive: true
  });
  await M('B2BWallet').create({ companyId: company._id, balance: 100000 });
  await M('B2BPricingRule').create({
    name: 'AC Repair', service: 'AC Repair', baseAmount: 1200, taxPercent: 18,
    serviceTier: 'any', isActive: true
  });

  await db.collection('demo_meta').insertOne({ seededAt: new Date() });
  await mongoose.disconnect();
  console.log('[demo] Seeded.');
}

seed().then(() => process.exit(0)).catch((err) => {
  console.error('[demo] Seed failed:', err.message);
  process.exit(1);
});
