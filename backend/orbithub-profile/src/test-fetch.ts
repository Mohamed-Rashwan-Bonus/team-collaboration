console.error("000 TEST FILE STARTED");
import "dotenv/config";
import { fetchProfileData } from "./fetchprofiledata.js";

async function main() {
  const targetUsername = process.argv[2] || "octocat";
  console.error("STEP 1: Calling fetchProfileData for", targetUsername);
  const result = await fetchProfileData(targetUsername);
  console.error("STEP 2: Returned result =", result);
}

main().catch((err) => {
  console.error("STEP 3: Caught error =", err);
  process.exit(1);
});