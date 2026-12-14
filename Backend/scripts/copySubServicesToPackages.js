/**
 * Copies each service's general sub-services into Packages, the list the admin
 * panel edits and the app now reads.
 *
 *   node scripts/copySubServicesToPackages.js           shows what would be added
 *   node scripts/copySubServicesToPackages.js --apply   adds it
 *
 * It only adds. Nothing is changed or deleted, and a name the service already
 * has in Packages is skipped, so running it again adds nothing. The copies get
 * new ids: the price calculation adds up both lists by id, so a shared id would
 * be charged twice on a server still running the earlier code.
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const mongoose = require('mongoose');

const sameId = (a, b) => String(a) === String(b);
const nameKey = (name) => String(name || '').trim().toLowerCase();

const planCopies = (services, subServices, packages) => services.map((service) => {
  const active = subServices.filter((s) => sameId(s.serviceId, service._id) && s.isActive !== false);
  const existing = packages.filter((p) => sameId(p.serviceId, service._id));
  const taken = new Set(existing.map((p) => nameKey(p.name)));
  const add = [];
  active
    .filter((s) => !s.brandId) // the per-brand rows are repeats of the general ones
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
    .forEach((s) => {
      if (taken.has(nameKey(s.name))) return;
      taken.add(nameKey(s.name));
      add.push({
        serviceId: service._id,
        name: s.name,
        description: s.description || '',
        price: s.price,
        sortOrder: s.sortOrder || 0,
        isActive: true,
        isRequired: false,
        brandIds: [],
        issueIds: []
      });
    });
  return {
    service,
    add,
    // Hidden from customers until now, because sub-services took priority
    reappearing: active.length ? existing.filter((p) => p.isActive !== false) : [],
    onlyPerBrand: active.length > 0 && active.every((s) => s.brandId)
  };
}).filter((plan) => plan.add.length || plan.onlyPerBrand);

const main = async () => {
  const apply = process.argv.includes('--apply');
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) throw new Error('MONGODB_URI is not set in Backend/.env');

  // Reading must not create indexes or collections
  mongoose.set('autoIndex', false);
  mongoose.set('autoCreate', false);
  const OneTimeService = require('../models/OneTimeService');
  const OneTimeSubService = require('../models/OneTimeSubService');
  const ServicePackage = require('../models/ServicePackage');
  await mongoose.connect(uri);
  console.log(`Database: ${mongoose.connection.name}\n`);

  const plans = planCopies(
    await OneTimeService.find().select('name').sort({ name: 1 }).lean(),
    await OneTimeSubService.find().lean(),
    await ServicePackage.find().lean()
  );

  plans.forEach(({ service, add, reappearing, onlyPerBrand }) => {
    console.log(service.name);
    add.forEach((p) => console.log(`  + ${p.name}  ₹${p.price}`));
    reappearing.forEach((p) => console.log(`  already in Packages, customers will now see it: ${p.name}  ₹${p.price}`));
    if (onlyPerBrand) console.log('  WARNING: has only per-brand items, add these in the admin by hand');
  });

  const rows = plans.flatMap((plan) => plan.add);
  if (!apply) {
    console.log(`\n${rows.length} packages would be added. Nothing was saved. Run again with --apply to add them.`);
  } else {
    if (rows.length) await ServicePackage.insertMany(rows);
    console.log(`\nAdded ${rows.length} packages.`);
  }
};

if (require.main === module) {
  main()
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { planCopies };
