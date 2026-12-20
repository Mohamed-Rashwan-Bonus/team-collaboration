import express from "express";
import { fetchGitHubUser, fetchGitHubRepos } from "./fetch.js";

const app = express();
const PORT = 3000;

// تشغيل ملفات الواجهة مثل index.html
app.use(express.static("."));

// رابط API لجلب بيانات المستخدم والمستودعات
app.get("/api/github/:username", async (req, res) => {
  try {
    const { username } = req.params;
    const [user, repos] = await Promise.all([
      fetchGitHubUser(username),
      fetchGitHubRepos(username),
    ]);
    res.json({ user, repos });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`السيرفر شغال على: http://localhost:${PORT}`);
});