import { fetchGitHubUser, fetchGitHubRepos } from "./fetch.js";

async function loadProfile(username) {
  try {
    const [user, repos] = await Promise.all([
      fetchGitHubUser(username),
      fetchGitHubRepos(username),
    ]);

    console.log("--------------------------------");
    console.log("الاسم:", user.name || user.login);
    console.log("المتابعين:", user.followers);
    console.log("عدد المستودعات:", repos.length);
    console.log(
      "أحدث 3 مستودعات:",
      repos.slice(0, 3).map((r) => r.name)
    );
    console.log("--------------------------------");
  } catch (err) {
    console.error("خطأ أثناء تحميل البروفايل:", err.message);
  }
}

loadProfile("octocat");