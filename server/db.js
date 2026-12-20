import dns from 'node:dns';
import { MongoClient } from 'mongodb';

let client = null;
let dbInstance = null;
let connectPromise = null;
let lastError = '';

export function getMongoConfig() {
  const uri = String(process.env.MONGODB_URI || '').trim();
  const dbName = String(process.env.MONGODB_DB_NAME || '').trim() || inferDbName(uri) || 'libraone';
  return { uri, dbName };
}

function inferDbName(uri) {
  if (!uri) return '';
  try {
    const withoutQuery = uri.split('?')[0];
    const match = withoutQuery.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^/]+)$/);
    return match?.[1] ? decodeURIComponent(match[1]) : '';
  } catch {
    return '';
  }
}

export async function connectMongo() {
  const { uri, dbName } = getMongoConfig();
  if (!uri) {
    lastError = 'MONGODB_URI is not configured in .env';
    return null;
  }
  if (dbInstance) return dbInstance;
  if (connectPromise) return connectPromise;

  connectPromise = (async () => {
    const attemptConnect = async () => {
      const nextClient = new MongoClient(uri, {
        serverSelectionTimeoutMS: 8000,
        maxPoolSize: 10,
      });
      await nextClient.connect();
      const db = nextClient.db(dbName);
      await db.command({ ping: 1 });
      return { nextClient, db };
    };

    try {
      let result;
      try {
        result = await attemptConnect();
      } catch (firstErr) {
        const msg = String(firstErr?.message || '');
        if (
          uri.startsWith('mongodb+srv://') &&
          (msg.includes('querySrv') || msg.includes('ECONNREFUSED') || msg.includes('ETIMEOUT'))
        ) {
          dns.setServers(['8.8.8.8', '1.1.1.1']);
          result = await attemptConnect();
        } else {
          throw firstErr;
        }
      }
      client = result.nextClient;
      dbInstance = result.db;
      lastError = '';
      console.log(`[MongoDB] Connected to database "${dbName}"`);
      return dbInstance;
    } catch (err) {
      lastError = err?.message || 'Failed to connect to MongoDB';
      console.error('[MongoDB] Connection error:', lastError);
      client = null;
      dbInstance = null;
      return null;
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
}

export async function getDb() {
  if (dbInstance) return dbInstance;
  return connectMongo();
}

export function getMongoStatus() {
  const { uri, dbName } = getMongoConfig();
  return {
    configured: Boolean(uri),
    connected: Boolean(dbInstance),
    dbName,
    error: dbInstance ? '' : lastError,
  };
}

export async function getBootstrapData() {
  const db = await getDb();
  if (!db) return null;

  const metaDoc = await db.collection('app_meta').findOne({ _id: 'main' });
  if (!metaDoc?.registry) {
    return { initialized: false, registry: null, tenantsData: {} };
  }

  const tenantDocs = await db.collection('tenants').find({}).toArray();
  const tenantsData = {};
  for (const doc of tenantDocs) {
    if (doc?._id && doc.data) {
      tenantsData[String(doc._id)] = { ...doc.data, sess: null };
    }
  }

  return {
    initialized: true,
    registry: metaDoc.registry,
    tenantsData,
  };
}

export async function seedBootstrapData(registry, tenantsData = {}) {
  const db = await getDb();
  if (!db || !registry) return false;

  const existing = await db.collection('app_meta').findOne({ _id: 'main' });
  if (existing?.registry) {
    return false;
  }

  const now = new Date();
  await db.collection('app_meta').updateOne(
    { _id: 'main' },
    { $set: { registry, updatedAt: now } },
    { upsert: true }
  );

  const entries = Object.entries(tenantsData || {});
  for (const [tenantId, data] of entries) {
    if (!tenantId || !data) continue;
    const safeCopy = { ...data, sess: null };
    await db.collection('tenants').updateOne(
      { _id: String(tenantId) },
      { $set: { data: safeCopy, updatedAt: now } },
      { upsert: true }
    );
  }
  return true;
}

export async function saveRegistryToDb(registry) {
  const db = await getDb();
  if (!db || !registry) return false;

  await db.collection('app_meta').updateOne(
    { _id: 'main' },
    { $set: { registry, updatedAt: new Date() } },
    { upsert: true }
  );
  return true;
}

export async function getTenantFromDb(tenantId) {
  const db = await getDb();
  if (!db || !tenantId) return null;

  const doc = await db.collection('tenants').findOne({ _id: String(tenantId) });
  return doc?.data ? { ...doc.data, sess: null } : null;
}

export async function saveTenantToDb(tenantId, tenantState) {
  const db = await getDb();
  if (!db || !tenantId || !tenantState) return false;

  const safeCopy = { ...tenantState, sess: null };
  await db.collection('tenants').updateOne(
    { _id: String(tenantId) },
    { $set: { data: safeCopy, updatedAt: new Date() } },
    { upsert: true }
  );
  return true;
}

export async function deleteTenantFromDb(tenantId) {
  const db = await getDb();
  if (!db || !tenantId) return false;

  await db.collection('tenants').deleteOne({ _id: String(tenantId) });
  return true;
}

export async function getSmtpConfigFromDb() {
  const db = await getDb();
  if (!db) return null;

  const doc = await db.collection('app_meta').findOne({ _id: 'smtp_config' });
  return doc?.config || null;
}

export async function saveSmtpConfigToDb(config) {
  const db = await getDb();
  if (!db || !config) return false;

  await db.collection('app_meta').updateOne(
    { _id: 'smtp_config' },
    { $set: { config, updatedAt: new Date() } },
    { upsert: true }
  );
  return true;
}
