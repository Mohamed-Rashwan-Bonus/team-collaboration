import { pgTable, serial, text, integer, timestamp, boolean, jsonb } from "drizzle-orm/pg-core";

export const developerIdentities = pgTable("developer_identities", {
  id: serial("id").primaryKey(),
  githubUsername: text("github_username").notNull().unique(),
  topSpecialization: text("top_specialization").notNull(),
  confidenceScore: integer("confidence_score").notNull(),
  specializationsBreakdown: jsonb("specializations_breakdown").notNull(),
  profileChecklist: jsonb("profile_checklist").notNull(),
  generatedReadme: text("generated_readme"),
  analyzedAt: timestamp("analyzed_at").defaultNow().notNull(),
});

export const developerRoadmaps = pgTable("developer_roadmaps", {
  id: serial("id").primaryKey(),
  githubUsername: text("github_username")
    .notNull()
    .references(() => developerIdentities.githubUsername, { onDelete: "cascade" }),
  trackName: text("track_name").notNull(), // e.g. "Frontend", "Data / AI", "Mobile / Backend", "Systems"
  stepOrder: integer("step_order").notNull(),
  skillTitle: text("skill_title").notNull(),
  description: text("description").notNull(),
  isCompleted: boolean("is_completed").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
