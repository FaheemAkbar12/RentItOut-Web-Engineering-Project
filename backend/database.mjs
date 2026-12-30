import mongoose from "mongoose";

export function databaseOptions(uri) {
  if (/^mongodb(?:\+srv)?:\/\/[^:/@]+:@/.test(uri))
    throw Object.assign(new Error("Empty database password"), {
      code: "EMPTY_PASSWORD",
    });
  if (!uri) throw new Error("Set MONGODB_URI in .env.");
  if (/<db_password>|%3cdb_password%3e/i.test(uri))
    throw new Error(
      "Replace <db_password> in MONGODB_URI with the URL-encoded database password.",
    );
  if (!/^mongodb(?:\+srv)?:\/\//.test(uri))
    throw new Error("Check the MongoDB URI format.");
  const path = uri.split("?")[0].split("://")[1].split("/")[1];
  return {
    serverSelectionTimeoutMS: 8000,
    connectTimeoutMS: 8000,
    ...(!path && { dbName: "rentitout" }),
  };
}

// Use the driver without registering any models or creating indexes.
export async function probe(uri) {
  const client = new mongoose.mongo.MongoClient(uri, databaseOptions(uri));
  try {
    await client.connect();
    const db = client.db();
    const { ok } = await db.command({ ping: 1 });
    const hello = await db.command({ hello: 1 });
    return {
      connected: ok === 1,
      rentitout: db.databaseName === "rentitout",
      transactionTopology: Boolean(hello.setName || hello.msg === "isdbgrid"),
    };
  } finally {
    await client.close();
  }
}
