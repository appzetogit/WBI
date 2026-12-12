/**
 * `npm run demo`            start the demo backend (seeds on first run)
 * `npm run demo -- --reset` wipe the demo data and seed it again
 *
 * Uses its own MongoDB and Redis on this machine, with fixed OTPs and no
 * SMS/email. Needs `mongod` and `redis-server` installed. Backend/.env is not
 * changed, and the database it points to is only read (catalog copy).
 */
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { MongoClient } = require('mongodb');

const BACKEND = path.join(__dirname, '../..');
const HOME = path.join(os.homedir(), '.wbi-demo');
const MONGO_PORT = 27500;
const REDIS_PORT = 6395;
const PORT = Number(process.env.DEMO_PORT) || 5000;
const MONGODB_URI = `mongodb://127.0.0.1:${MONGO_PORT}/wbi_demo?replicaSet=rs0`;

const env = {
  ...process.env,
  PORT: String(PORT),
  NODE_ENV: 'development',
  USE_DEFAULT_OTP: 'true',
  MONGODB_URI,
  REDIS_ENABLED: 'true',
  REDIS_URL: `redis://127.0.0.1:${REDIS_PORT}`,
  REDIS_HOST: '127.0.0.1',
  REDIS_PORT: String(REDIS_PORT),
  RATE_LIMIT_MAX: '5000',
  // Blank values stay blank (dotenv does not override them): nothing is sent out
  SMS_INDIA_HUB_API_KEY: '',
  EMAIL_USER: '',
  EMAIL_PASS: ''
};

const children = [];
const stopAll = () => children.forEach((c) => c.kill('SIGTERM'));
process.on('SIGINT', stopAll);
process.on('SIGTERM', stopAll);
process.on('SIGHUP', stopAll);
process.on('exit', stopAll);

const isListening = (port) => new Promise((resolve) => {
  const socket = net.connect(port, '127.0.0.1');
  socket.once('connect', () => { socket.destroy(); resolve(true); });
  socket.once('error', () => resolve(false));
});

async function startService(name, command, args, port) {
  if (await isListening(port)) return;
  const child = spawn(command, args, { stdio: 'ignore', detached: true });
  child.on('error', (err) => {
    console.error(`[demo] Could not start ${name}: ${err.message}`);
    process.exit(1);
  });
  children.push(child);
  for (let i = 0; i < 100; i++) {
    if (await isListening(port)) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`${name} did not start on port ${port}`);
}

async function isSeeded() {
  const client = new MongoClient(`mongodb://127.0.0.1:${MONGO_PORT}/?directConnection=true`);
  await client.connect();
  try {
    await client.db('admin').command({
      replSetInitiate: { _id: 'rs0', members: [{ _id: 0, host: `127.0.0.1:${MONGO_PORT}` }] }
    }).catch((err) => { if (err.codeName !== 'AlreadyInitialized') throw err; });
    for (let i = 0; i < 100; i++) {
      const hello = await client.db('admin').command({ hello: 1 });
      if (hello.isWritablePrimary) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    return Boolean(await client.db('wbi_demo').collection('demo_meta').findOne());
  } finally {
    await client.close();
  }
}

/** Sample bulk-upload sheet for the B2B part of the demo, dated tomorrow. */
function writeSampleSheet() {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const date = [d.getDate(), d.getMonth() + 1, d.getFullYear()].map((n) => String(n).padStart(2, '0')).join('/');
  const rows = [
    'Customer Name,Phone,Email,Address,City,State,Pincode,Latitude,Longitude,Service,Sub Service,Priority,Preferred Date,Preferred Time'
  ];
  for (let i = 1; i <= 3; i++) {
    rows.push(`Store ${i} Manager,987654320${i},store${i}@demo.wbi.test,"Shop ${i}, Vijay Nagar",Indore,Madhya Pradesh,45200${i},${(22.7196 + i * 0.001).toFixed(4)},${(75.8577 + i * 0.001).toFixed(4)},AC Repair,Gas Refill,Medium,${date},10:00-12:00`);
  }
  // One bad row, to show validation errors
  rows.push(`Wrong Number,12345,,"Shop X, Palasia",Indore,Madhya Pradesh,452001,22.7196,75.8577,AC Repair,,Medium,${date},`);
  const file = path.join(__dirname, 'demo-jobs.csv');
  fs.writeFileSync(file, rows.join('\n'));
  return file;
}

async function main() {
  if (await isListening(PORT)) {
    console.error(`[demo] Port ${PORT} is in use. Stop your normal backend first, then run this again.`);
    process.exit(1);
  }
  fs.mkdirSync(path.join(HOME, 'db'), { recursive: true });
  await startService('MongoDB', 'mongod', ['--dbpath', path.join(HOME, 'db'), '--port', String(MONGO_PORT), '--bind_ip', '127.0.0.1', '--replSet', 'rs0'], MONGO_PORT);
  await startService('Redis', 'redis-server', ['--port', String(REDIS_PORT), '--bind', '127.0.0.1', '--save', '', '--appendonly', 'no'], REDIS_PORT);

  if (!(await isSeeded()) || process.argv.includes('--reset')) {
    const result = spawnSync(process.execPath, [path.join(__dirname, 'seed.js')], { cwd: BACKEND, env, stdio: 'inherit' });
    if (result.status !== 0) process.exit(1);
  }

  const sheet = writeSampleSheet();
  console.log(`
  DEMO LOGINS (OTP / password: 123456)
    Customer   /user/login      phone 9000000001  (OTP)
    Worker     /worker/login    phone 9000000005
    Engineer   /engineer/login  phone 9000000002
    Vendor     /vendor/login    phone 9000000003
    B2B        /b2b/login       b2b@demo.wbi.test
  Job start code for customer bookings: 1234
  B2B bulk upload sheet: ${sheet}
`);

  const server = spawn(process.execPath, ['server.js'], { cwd: BACKEND, env, stdio: 'inherit' });
  children.push(server);
  server.on('exit', (code) => process.exit(code || 0));
}

main().catch((err) => {
  console.error('[demo]', err.message);
  process.exit(1);
});
