/** Turns a MongoDB connection error into a plain explanation (never includes the connection string). */
export function explainDbError(err) {
  const msg = `${err?.name ?? ""} ${err?.message ?? ""} ${err?.reason?.message ?? ""}`;
  if (/bad auth|authentication failed|auth.*fail/i.test(msg))
    return "Database login failed: the username or password in MONGODB_URI is wrong (check Database Access in MongoDB Atlas; special characters in the password must be URL-encoded).";
  if (/ENOTFOUND|querySrv|EREFUSED|getaddrinfo/i.test(msg))
    return "Database host not found: the cluster address in MONGODB_URI is wrong or mistyped.";
  if (/Invalid scheme|Invalid connection string|URI must include|mongodb\+srv URI/i.test(msg))
    return "MONGODB_URI is not a valid connection string. It must start with mongodb+srv:// (paste it without quotes).";
  if (/whitelist|IP.*(access|allow)|ServerSelection|timed out|ECONNREFUSED|ETIMEDOUT/i.test(msg))
    return "Database refused the connection from this server's IP. In MongoDB Atlas → Network Access, add 0.0.0.0/0 (Allow access from anywhere).";
  return "Can't reach the database. Check MONGODB_URI and MongoDB Atlas Network Access.";
}
