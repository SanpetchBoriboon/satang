// Seeds mock/paymentrecords/*.json into the local MongoDB. Re-running overwrites the same documents.
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { createRequire } = require('node:module');

const requireApi = createRequire(join(__dirname, '../apps/api/package.json'));
const mongoose = requireApi('mongoose');
const { hash } = requireApi('argon2');
const { LEGACY_SUBCATEGORIES } = requireApi('@expense-planner/shared');
const { EJSON } = mongoose.mongo.BSON;
// the export has no `parent` column, which would flatten every subcategory into a main category
const PARENT_BY_ID = new Map(LEGACY_SUBCATEGORIES.map((category) => [category.id, category.parent]));

const DIR = join(__dirname, '../mock/paymentrecords');
const PASSWORD = 'password123';
// sessions and ratelimits are runtime state, not data
const COLLECTIONS = [
  'users', 'profilesettings', 'categories', 'budgets', 'transactions', 'recurringitems',
  'debts', 'paymentrecords', 'paymentmethods', 'investmentplans', 'statements',
];

// The export stores ObjectId/Date as strings holding Extended JSON, and writes unset fields as null,
// which the API rejects. Returning undefined drops the field.
const revive = (_key, value) => {
  if (value === null) return undefined;
  return typeof value === 'string' && /^\{"\$(oid|date)":/.test(value) ? EJSON.parse(value) : value;
};

async function main() {
  const uri = process.env.MONGODB_URI ?? 'mongodb://localhost:27018/expense_planner?directConnection=true';
  if (!/^mongodb:\/\/(localhost|127\.0\.0\.1)[:/]/.test(uri)) throw new Error('seed-mock only writes to a local MongoDB');

  await mongoose.connect(uri);
  try {
    for (const name of COLLECTIONS) {
      const file = join(DIR, `${name}.json`);
      if (!existsSync(file)) continue;
      const docs = JSON.parse(readFileSync(file, 'utf8'), revive);
      if (name === 'users') {
        // the exported Google link points at production Firebase, so sign in locally with a password instead
        for (const user of docs) {
          delete user.firebaseUid;
          user.passwordHash = await hash(PASSWORD);
        }
      }
      if (name === 'categories') {
        for (const category of docs) {
          if (PARENT_BY_ID.get(category.id)) category.parent ??= PARENT_BY_ID.get(category.id);
        }
      }
      if (docs.length) {
        await mongoose.connection.collection(name).bulkWrite(
          docs.map((doc) => ({ replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true } })),
        );
      }
      console.log(`${name}: ${docs.length}`);
      if (name === 'users') for (const user of docs) console.log(`  login: ${user.email} / ${PASSWORD}`);
    }
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
