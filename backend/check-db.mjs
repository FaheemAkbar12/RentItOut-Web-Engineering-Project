import { config } from "dotenv";
import { probe } from "./database.mjs";

config({ quiet: true });
const uri = process.env.MONGODB_URI;
try {
  const result = await probe(uri);
  console.log(result);
  if (!Object.values(result).every(Boolean)) process.exitCode = 1;
} catch (error) {
  const reason =
    error.code === "EMPTY_PASSWORD"
      ? "MongoDB password is empty. Enter it between the username colon and @ in .env."
      : !uri || /<db_password>|%3cdb_password%3e/i.test(uri)
        ? "Missing URI or unreplaced password placeholder."
        : [18, 8000].includes(error.code)
          ? "Atlas rejected authentication. Check the database user and password."
          : /querySrv|queryTxt|ENOTFOUND|EACCES|ETIMEOUT/.test(error.message)
            ? "Atlas DNS or network access unavailable."
            : error.name === "MongoServerSelectionError"
              ? "Check Atlas network access, cluster availability and TLS."
              : "Check URI format and percent-encoding of the password.";
  console.error(reason);
  process.exitCode = 1;
}
