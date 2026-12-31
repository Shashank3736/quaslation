import { jsonb, check, primaryKey, uuid, pgTable, varchar, timestamp, text, integer, uniqueIndex, foreignKey, serial, doublePrecision, index, boolean, pgEnum } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

export const role = pgEnum("Role", ['ADMIN', 'SUBSCRIBER', 'MEMBER'])
export const workStatus = pgEnum("WorkStatus", ["UNKNOWN", "ONGOING", "COMPLETED", "HIATUS", "CANCELLED"]);
export const catalogTermKind = pgEnum("CatalogTermKind", ["GENRE", "TAG", "WARNING"]);
const instant = (name: string) => timestamp(name, { withTimezone: true, precision: 3 });

export const prismaMigrations = pgTable("_prisma_migrations", {
	id: varchar("id", { length: 36 }).primaryKey().notNull(),
	checksum: varchar("checksum", { length: 64 }).notNull(),
	finishedAt: timestamp("finished_at", { withTimezone: true, mode: 'string' }),
	migrationName: varchar("migration_name", { length: 255 }).notNull(),
	logs: text("logs"),
	rolledBackAt: timestamp("rolled_back_at", { withTimezone: true, mode: 'string' }),
	startedAt: timestamp("started_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	appliedStepsCount: integer("applied_steps_count").default(0).notNull(),
}).enableRLS();

export const volume = pgTable("Volume", {
	id: serial("id").primaryKey().notNull(),
	createdAt: timestamp("createdAt", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	publishedAt: timestamp("publishedAt", { precision: 3 }),
	updatedAt: timestamp("updatedAt", { precision: 3 }).notNull().defaultNow(),
	number: doublePrecision("number").notNull(),
	title: text("title"),
	novelId: integer("novelId").notNull(),
},
(table) => {
	return {
		novelIdNumberKey: uniqueIndex("Volume_novelId_number_key").using("btree", table.novelId.asc().nullsLast(), table.number.asc().nullsLast()),
		volumeNovelIdFkey: foreignKey({
			columns: [table.novelId],
			foreignColumns: [novel.id],
			name: "Volume_novelId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
	}
}).enableRLS();

export const profile = pgTable("Profile", {
	id: text("id").primaryKey().notNull(),
	email: text("email"),
	role: role("role").default('MEMBER').notNull(),
	username: text("username"),
	firstName: text("firstName"),
	lastName: text("lastName"),
	imageUrl: text("imageUrl"),
	bio: text("bio"),
	createdAt: timestamp("createdAt", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updatedAt", { precision: 3 }).defaultNow().notNull(),
},
(table) => {
	return {
		emailKey: uniqueIndex("Profile_email_key").using("btree", table.email.asc().nullsLast()),
	}
}).enableRLS();

export const richText = pgTable("RichText", {
	id: serial("id").primaryKey().notNull(),
	text: text("text").notNull(),
	html: text("html").notNull(),
	markdown: text("markdown").notNull(),
}).enableRLS();

export const novel = pgTable("Novel", {
	id: serial("id").primaryKey().notNull(),
	slug: text("slug").notNull(),
	title: text("title").notNull(),
	originalTitle: text("originalTitle"),
	alternateTitles: text("alternateTitles").array().notNull().default(sql`'{}'::text[]`),
	originalLanguage: text("originalLanguage"),
	workType: text("workType"),
	releaseYear: integer("releaseYear"),
	originalStatus: workStatus("originalStatus").notNull().default("UNKNOWN"),
	translationStatus: workStatus("translationStatus").notNull().default("UNKNOWN"),
	totalChapterCount: integer("totalChapterCount"),
	thumbnail: text("thumbnail"),
	createdAt: timestamp("createdAt", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	publishedAt: timestamp("publishedAt", { precision: 3 }),
	updatedAt: timestamp("updatedAt", { precision: 3 }).notNull().defaultNow(),
	richTextId: integer("richTextId").notNull(),
},
(table) => {
	return {
		releaseYearRange: check("Novel_release_year_range", sql`${table.releaseYear} IS NULL OR ${table.releaseYear} BETWEEN 1 AND 9999`),
		totalChapterCountNonnegative: check("Novel_total_chapter_count_nonnegative", sql`${table.totalChapterCount} IS NULL OR ${table.totalChapterCount} >= 0`),
		originalTitleIdx: index("Novel_original_title_idx").on(table.originalTitle),
		alternateTitlesIdx: index("Novel_alternate_titles_idx").using("gin", table.alternateTitles),
		translationStatusIdx: index("Novel_translation_status_idx").on(table.translationStatus),
		originalStatusIdx: index("Novel_original_status_idx").on(table.originalStatus),
		richTextIdKey: uniqueIndex("Novel_richTextId_key").using("btree", table.richTextId.asc().nullsLast()),
		slugKey: uniqueIndex("Novel_slug_key").using("btree", table.slug.asc().nullsLast()),
		titleKey: uniqueIndex("Novel_title_key").using("btree", table.title.asc().nullsLast()),
		novelRichTextIdFkey: foreignKey({
			columns: [table.richTextId],
			foreignColumns: [richText.id],
			name: "Novel_richTextId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
	}
}).enableRLS();

export const catalogTerm = pgTable("CatalogTerm", {
	id: serial("id").primaryKey(),
	kind: catalogTermKind("kind").notNull(),
	label: text("label").notNull(),
	slug: text("slug").notNull(),
	createdAt: instant("createdAt").notNull().defaultNow(),
}, t => [
	uniqueIndex("catalog_term_kind_slug").on(t.kind, t.slug),
	uniqueIndex("catalog_term_kind_label").on(t.kind, t.label),
]).enableRLS();

export const novelTerm = pgTable("NovelTerm", {
	novelId: integer("novelId").notNull().references(() => novel.id, { onDelete: "cascade" }),
	termId: integer("termId").notNull().references(() => catalogTerm.id, { onDelete: "cascade" }),
	createdAt: instant("createdAt").notNull().defaultNow(),
}, t => [
	primaryKey({ columns: [t.novelId, t.termId] }),
	index("novel_term_term").on(t.termId, t.novelId),
]).enableRLS();

export const novelCredit = pgTable("NovelCredit", {
	id: serial("id").primaryKey(),
	novelId: integer("novelId").notNull().references(() => novel.id, { onDelete: "cascade" }),
	name: text("name").notNull(),
	role: text("role").notNull(),
	sortOrder: integer("sortOrder").notNull().default(0),
}, t => [
	uniqueIndex("novel_credit_identity").on(t.novelId, t.role, t.name),
	index("novel_credit_name").on(t.name),
]).enableRLS();

export const novelSource = pgTable("NovelSource", {
	id: serial("id").primaryKey(),
	novelId: integer("novelId").notNull().references(() => novel.id, { onDelete: "cascade" }),
	label: text("label").notNull(),
	url: text("url").notNull(),
	sortOrder: integer("sortOrder").notNull().default(0),
}, t => [
	uniqueIndex("novel_source_url").on(t.novelId, t.url),
	index("novel_source_novel").on(t.novelId, t.sortOrder),
]).enableRLS();

export const staffPick = pgTable("StaffPick", {
	novelId: integer("novelId").primaryKey().references(() => novel.id, { onDelete: "cascade" }),
	addedBy: text("addedBy").references(() => profile.id, { onDelete: "set null" }),
	note: text("note"),
	displayOrder: integer("displayOrder").notNull().default(0),
	createdAt: instant("createdAt").notNull().defaultNow(),
	updatedAt: instant("updatedAt").notNull().defaultNow(),
}, t => [
	index("staff_pick_order").on(t.displayOrder, t.updatedAt),
]).enableRLS();

export const chapter = pgTable("Chapter", {
	id: serial("id").primaryKey().notNull(),
	premium: boolean("premium").default(true).notNull(),
	slug: text("slug").notNull(),
	novelId: integer("novelId").notNull(),
	volumeId: integer("volumeId").notNull(),
	serial: integer("serial").notNull(),
	number: doublePrecision("number").notNull(),
	title: text("title").notNull(),
	createdAt: timestamp("createdAt", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	publishedAt: timestamp("publishedAt", { precision: 3 }),
	updatedAt: timestamp("updatedAt", { precision: 3 }).notNull().defaultNow(),
	richTextId: integer("richTextId").notNull(),
},
(table) => {
	return {
		novelIdSerialKey: uniqueIndex("Chapter_novelId_serial_key").using("btree", table.novelId.asc().nullsLast(), table.serial.asc().nullsLast()),
		premiumIdx: index("Chapter_premium_idx").using("btree", table.premium.asc().nullsLast()),
		serialIdx: index("Chapter_serial_idx").using("btree", table.serial.asc().nullsLast()),
		publishedAtIdx: index("Chapter_publishedAt_idx").using("btree", table.publishedAt.asc().nullsLast()),
		richTextIdKey: uniqueIndex("Chapter_richTextId_key").using("btree", table.richTextId.asc().nullsLast()),
		slugKey: uniqueIndex("Chapter_slug_key").using("btree", table.slug.asc().nullsLast()),
		volumeIdNumberKey: uniqueIndex("Chapter_volumeId_number_key").using("btree", table.volumeId.asc().nullsLast(), table.number.asc().nullsLast()),
		chapterNovelIdFkey: foreignKey({
			columns: [table.novelId],
			foreignColumns: [novel.id],
			name: "Chapter_novelId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
		chapterRichTextIdFkey: foreignKey({
			columns: [table.richTextId],
			foreignColumns: [richText.id],
			name: "Chapter_richTextId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
		chapterVolumeIdFkey: foreignKey({
			columns: [table.volumeId],
			foreignColumns: [volume.id],
			name: "Chapter_volumeId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
	}
}).enableRLS();

// Legacy discussions have no chapter reference. The author number is local to
// the novel and deliberately has no relationship to a Supabase account.
export const archivedComment = pgTable("ArchivedComment", {
	id: integer("id").primaryKey(),
	novelId: integer("novelId").notNull().references(() => novel.id, { onDelete: "restrict", onUpdate: "cascade" }),
	authorNumber: integer("authorNumber").notNull(),
	content: text("content").notNull(),
	createdAt: timestamp("createdAt", { precision: 3, mode: "string" }).notNull(),
	updatedAt: timestamp("updatedAt", { precision: 3, mode: "string" }).notNull(),
	isHidden: boolean("isHidden").notNull(),
	isEdited: boolean("isEdited").notNull(),
}, (table) => [
	index("ArchivedComment_novel_created_idx").on(table.novelId, table.createdAt, table.id),
]).enableRLS();

export const comment = pgTable("Comment", {
	chapterId: integer("chapterId").references(() => chapter.id, { onDelete: "cascade" }),
	parentId: integer("parentId"),
	id: serial("id").primaryKey().notNull(),
	content: text("content").notNull(),
	spoiler: boolean("spoiler").notNull().default(false),
	createdAt: timestamp("createdAt", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updatedAt", { precision: 3 }).notNull().defaultNow(),
	isHidden: boolean("isHidden").default(false).notNull(),
	isEdited: boolean("isEdited").default(false).notNull(),
	novelId: integer("novelId").notNull(),
	userId: text("userId").notNull(),
},
(table) => {
	return {
		chapterIdx: index("Comment_chapter_idx").on(table.chapterId),
		parentIdx: index("Comment_parent_idx").on(table.parentId, table.createdAt),
		novelIdIdx: index("Comment_novelId_idx").using("btree", table.novelId.asc().nullsLast()),
		userIdIdx: index("Comment_userId_idx").using("btree", table.userId.asc().nullsLast()),
		createdAtIdx: index("Comment_createdAt_idx").using("btree", table.createdAt.desc().nullsLast()),
		commentNovelIdFkey: foreignKey({
			columns: [table.novelId],
			foreignColumns: [novel.id],
			name: "Comment_novelId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
		commentUserIdFkey: foreignKey({
			columns: [table.userId],
			foreignColumns: [profile.id],
			name: "Comment_userId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
		commentParentIdFkey: foreignKey({
			columns: [table.parentId],
			foreignColumns: [table.id],
			name: "Comment_parentId_fkey",
		}).onDelete("cascade"),
		commentNotSelf: check("Comment_not_self_parent", sql`${table.parentId} IS NULL OR ${table.parentId} <> ${table.id}`),
	}
}).enableRLS();

export const teamRole = pgEnum("TeamRole", ["TRANSLATOR", "EDITOR", "MODERATOR"]);

// Keep a record after revocation. A moderator's accepted invitation is their
// site-wide grant. Neither kind of grant changes Profile.role.
export const teamInvite = pgTable("TeamInvite", {
	id: uuid("id").defaultRandom().primaryKey(),
	email: text("email").notNull(),
	role: teamRole("role").notNull(),
	novelId: integer("novelId").references(() => novel.id),
	invitedBy: text("invitedBy").references(() => profile.id, { onDelete: "set null" }),
	createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
	expiresAt: timestamp("expiresAt", { withTimezone: true }).notNull(),
	acceptedBy: text("acceptedBy").references(() => profile.id, { onDelete: "set null" }),
	acceptedAt: timestamp("acceptedAt", { withTimezone: true }),
	revokedBy: text("revokedBy").references(() => profile.id, { onDelete: "set null" }),
	revokedAt: timestamp("revokedAt", { withTimezone: true }),
}, t => [
	check("invite_scope", sql`(${t.role} = 'MODERATOR') = (${t.novelId} IS NULL)`),
	index("invite_inbox").on(t.email, t.expiresAt),
	uniqueIndex("active_moderator").on(t.acceptedBy)
		.where(sql`${t.role} = 'MODERATOR' AND ${t.revokedAt} IS NULL`),
]).enableRLS();

export const novelAssignment = pgTable("NovelAssignment", {
	profileId: text("profileId").notNull().references(() => profile.id, { onDelete: "cascade" }),
	novelId: integer("novelId").notNull().references(() => novel.id),
	role: teamRole("role").notNull(),
	inviteId: uuid("inviteId").notNull().unique().references(() => teamInvite.id),
}, t => [
	primaryKey({ columns: [t.profileId, t.novelId, t.role] }),
	check("novel_role", sql`${t.role} IN ('TRANSLATOR', 'EDITOR')`),
]).enableRLS();

export const revisionState = pgEnum("RevisionState", [
	"DRAFT", "IN_REVIEW", "CHANGES_REQUESTED", "APPROVED", "IMPORTED",
]);

// Selection and live status are independent. Neither changes the reviewed text.
export const chapterRevision = pgTable("ChapterRevision", {
	id: serial("id").primaryKey(),
	chapterId: integer("chapterId").notNull().references(() => chapter.id),
	number: integer("number").notNull().default(1),
	authorId: text("authorId").references(() => profile.id, { onDelete: "set null" }),
	contributors: text("contributors").array().notNull().default(sql`'{}'::text[]`),
	title: text("title").notNull(),
	sourceText: text("sourceText").notNull().default(""),
	sourceRef: text("sourceRef"),
	markdown: text("markdown").notNull(),
	version: integer("version").notNull().default(1),
	state: revisionState("state").notNull().default("DRAFT"),
	selected: boolean("selected").notNull().default(false),
	live: boolean("live").notNull().default(false),
	submittedAt: timestamp("submittedAt", { withTimezone: true }),
	updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().notNull(),
}, t => [
	uniqueIndex("chapter_revision_number").on(t.chapterId, t.number),
	uniqueIndex("one_live_revision").on(t.chapterId).where(sql`${t.live}`),
	uniqueIndex("one_selected_revision").on(t.chapterId).where(sql`${t.selected}`),
	uniqueIndex("one_working_revision").on(t.chapterId).where(sql`${t.state} IN ('DRAFT', 'IN_REVIEW')`),
	check("selected_approved", sql`NOT ${t.selected} OR ${t.state} = 'APPROVED'`),
	check("live_approved", sql`NOT ${t.live} OR ${t.state} IN ('APPROVED','IMPORTED')`),
]).enableRLS();

export const revisionReview = pgTable("RevisionReview", {
	revisionId: integer("revisionId").primaryKey().references(() => chapterRevision.id),
	version: integer("version").notNull(),
	reviewerId: text("reviewerId").references(() => profile.id, { onDelete: "set null" }),
	approved: boolean("approved").notNull(),
	note: text("note"),
	createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}, t => [
	check("change_note", sql`${t.approved} OR nullif(btrim(${t.note}), '') IS NOT NULL`),
]).enableRLS();

export const profileVisibility = pgTable("ProfileVisibility", {
	profileId: text("profileId").primaryKey().references(() => profile.id, { onDelete: "cascade" }),
	publicId: uuid("publicId").notNull().defaultRandom(),
	profilePublic: boolean("profilePublic").notNull().default(false),
	favoritesPublic: boolean("favoritesPublic").notNull().default(false),
	reviewsPublic: boolean("reviewsPublic").notNull().default(false),
	statsPublic: boolean("statsPublic").notNull().default(false),
	updatedAt: instant("updatedAt").notNull().defaultNow(),
}, t => [
	uniqueIndex("profile_visibility_public_id").on(t.publicId),
	check("profile_visibility_requires_public", sql`${t.profilePublic} OR
	  (NOT ${t.favoritesPublic} AND NOT ${t.reviewsPublic} AND NOT ${t.statsPublic})`),
]).enableRLS();

export const novelFavorite = pgTable("NovelFavorite", {
	profileId: text("profileId").notNull().references(() => profile.id, { onDelete: "cascade" }),
	novelId: integer("novelId").notNull().references(() => novel.id, { onDelete: "cascade" }),
	createdAt: instant("createdAt").notNull().defaultNow(),
}, t => [
	primaryKey({ columns: [t.profileId, t.novelId] }),
	index("favorite_novel").on(t.novelId, t.profileId),
]).enableRLS();

export const reactionKind = pgEnum("ReactionKind", ["LIKE", "LOVE", "LAUGH", "WOW"]);
export const commentReaction = pgTable("CommentReaction", {
	commentId: integer("commentId").notNull().references(() => comment.id, { onDelete: "cascade" }),
	profileId: text("profileId").notNull().references(() => profile.id, { onDelete: "cascade" }),
	kind: reactionKind("kind").notNull(),
	createdAt: instant("createdAt").notNull().defaultNow(),
}, t => [
	primaryKey({ columns: [t.commentId, t.profileId] }),
	index("reaction_profile").on(t.profileId, t.createdAt),
]).enableRLS();

export const review = pgTable("Review", {
	id: serial("id").primaryKey(),
	novelId: integer("novelId").notNull().references(() => novel.id, { onDelete: "cascade" }),
	profileId: text("profileId").notNull().references(() => profile.id, { onDelete: "cascade" }),
	rating: integer("rating").notNull(),
	content: text("content"),
	ratingRemoved: boolean("ratingRemoved").notNull().default(false),
	isHidden: boolean("isHidden").notNull().default(false),
	createdAt: instant("createdAt").notNull().defaultNow(),
	updatedAt: instant("updatedAt").notNull().defaultNow(),
}, t => [
	uniqueIndex("review_profile_novel").on(t.profileId, t.novelId),
	index("review_novel_recent").on(t.novelId, t.createdAt),
	check("review_rating", sql`${t.rating} BETWEEN 1 AND 5`),
	check("review_content", sql`${t.content} IS NULL OR length(${t.content}) <= 4000`),
]).enableRLS();

export const reportTarget = pgEnum("ReportTarget", ["COMMENT", "REVIEW"]);
export const reportReason = pgEnum("ReportReason", ["SPOILER", "HARASSMENT", "SPAM", "OTHER"]);
export const reportState = pgEnum("ReportState", ["OPEN", "RESOLVED", "DISMISSED"]);
export const communityReport = pgTable("CommunityReport", {
	id: serial("id").primaryKey(),
	target: reportTarget("target").notNull(),
	targetId: integer("targetId").notNull(),
	reporterId: text("reporterId").notNull().references(() => profile.id, { onDelete: "cascade" }),
	reason: reportReason("reason").notNull(),
	details: varchar("details", { length: 1000 }),
	state: reportState("state").notNull().default("OPEN"),
	createdAt: instant("createdAt").notNull().defaultNow(),
	resolvedAt: instant("resolvedAt"),
	resolvedBy: text("resolvedBy").references(() => profile.id, { onDelete: "set null" }),
}, t => [
	index("report_state_recent").on(t.state, t.createdAt),
	uniqueIndex("report_open_duplicate").on(t.target, t.targetId, t.reporterId).where(sql`${t.state} = 'OPEN'`),
]).enableRLS();

export const moderationKind = pgEnum("ModerationKind", ["HIDE", "RESTORE", "DELETE", "REMOVE_RATING", "RESOLVE_REPORT", "DISMISS_REPORT"]);
export const moderationAction = pgTable("ModerationAction", {
	id: serial("id").primaryKey(),
	actorId: text("actorId").references(() => profile.id, { onDelete: "set null" }),
	target: reportTarget("target").notNull(),
	targetId: integer("targetId").notNull(),
	reportId: integer("reportId").references(() => communityReport.id, { onDelete: "set null" }),
	kind: moderationKind("kind").notNull(),
	reason: varchar("reason", { length: 1000 }).notNull(),
	createdAt: instant("createdAt").notNull().defaultNow(),
}, t => [
	index("moderation_target_recent").on(t.target, t.targetId, t.createdAt),
	index("moderation_actor_recent").on(t.actorId, t.createdAt),
]).enableRLS();

export const chapterRelease = pgTable("ChapterRelease", {
	chapterId: integer("chapterId").primaryKey().references(() => chapter.id, { onDelete: "cascade" }),
	scheduledAt: instant("scheduledAt"),
	releasedAt: instant("releasedAt"),
	publicAt: instant("publicAt"),
	unlockedAt: instant("unlockedAt"),
	revisedAt: instant("revisedAt"),
	delayDays: integer("delayDays").notNull().default(7),
	historical: boolean("historical").notNull().default(false),
}, t => [
	index("release_due").on(t.scheduledAt).where(sql`${t.releasedAt} is null`),
	index("unlock_due").on(t.publicAt).where(sql`${t.unlockedAt} is null`),
	check("valid_delay", sql`${t.delayDays} >= 0`),
	check("release_dates", sql`(${t.releasedAt} is null) = (${t.publicAt} is null) AND
	  (${t.publicAt} >= ${t.releasedAt}) AND (${t.unlockedAt} is null OR ${t.publicAt} is not null)`),
]).enableRLS();

export const eventKind = pgEnum("ReleaseKind", ["MEMBERS", "PUBLIC", "CORRECTION"]);
export const releaseEvent = pgTable("ReleaseEvent", {
	id: serial("id").primaryKey(),
	chapterId: integer("chapterId").notNull().references(() => chapter.id, { onDelete: "cascade" }),
	batch: uuid("batch").notNull(),
	kind: eventKind("kind").notNull(),
	occurredAt: instant("occurredAt").notNull().defaultNow(),
}, t => [
	uniqueIndex("release_audience").on(t.chapterId, t.kind).where(sql`${t.kind} <> 'CORRECTION'`),
	index("release_batch").on(t.batch),
]).enableRLS();

export const deliveryState = pgEnum("DeliveryState", ["PENDING", "SENDING", "CONFIRMED", "UNCERTAIN", "DISABLED"]);
export const deliveryChannel = pgEnum("DeliveryChannel", ["CACHE", "DISCORD"]);
export const notificationDelivery = pgTable("NotificationDelivery", {
	id: serial("id").primaryKey(),
	eventId: integer("eventId").notNull().references(() => releaseEvent.id, { onDelete: "cascade" }),
	channel: deliveryChannel("channel").notNull(),
	status: deliveryState("status").notNull().default("PENDING"),
	attempts: integer("attempts").notNull().default(0),
	nextAttempt: instant("nextAttempt").notNull().defaultNow(),
	confirmedAt: instant("confirmedAt"),
	detail: text("detail"),
}, t => [
	uniqueIndex("delivery_event_channel").on(t.eventId, t.channel),
	index("delivery_due").on(t.channel, t.status, t.nextAttempt),
]).enableRLS();

export const novelFollow = pgTable("NovelFollow", {
	profileId: text("profileId").notNull().references(() => profile.id, { onDelete: "cascade" }),
	novelId: integer("novelId").notNull().references(() => novel.id, { onDelete: "cascade" }),
	createdAt: instant("createdAt").notNull().defaultNow(),
}, t => [primaryKey({columns: [t.novelId, t.profileId]})]).enableRLS();

export const notification = pgTable("Notification", {
	id: serial("id").primaryKey(),
	profileId: text("profileId").notNull().references(() => profile.id, { onDelete: "cascade" }),
	novelId: integer("novelId").notNull().references(() => novel.id, { onDelete: "cascade" }),
	batch: uuid("batch").notNull(),
	createdAt: instant("createdAt").notNull().defaultNow(),
	readAt: instant("readAt"),
}, t => [
	uniqueIndex("inbox_batch").on(t.profileId, t.batch),
	index("inbox_recent").on(t.profileId, t.createdAt),
]).enableRLS();

export const translationProviderKind = pgEnum("TranslationProviderKind", [
	"GEMINI", "GRADIO", "OPENAI_COMPATIBLE", "CUSTOM",
]);

export const translationProvider = pgTable("TranslationProvider", {
	id: serial("id").primaryKey(),
	name: varchar("name", { length: 100 }).notNull(),
	kind: translationProviderKind("kind").notNull(),
	endpoint: text("endpoint"),
	model: varchar("model", { length: 200 }),
	credentialEnv: varchar("credentialEnv", { length: 100 }),
	dailyRequestsPerTranslator: integer("dailyRequestsPerTranslator").notNull().default(40),
	dailyCharacters: integer("dailyCharacters").notNull().default(1000000),
	enabled: boolean("enabled").notNull().default(false),
	updatedAt: instant("updatedAt").notNull().defaultNow(),
}, t => [
	uniqueIndex("translation_provider_name").on(t.name),
	check("translation_provider_request_limit", sql`${t.dailyRequestsPerTranslator} BETWEEN 1 AND 10000`),
	check("translation_provider_character_limit", sql`${t.dailyCharacters} BETWEEN 1 AND 100000000`),
]).enableRLS();

// A row is committed before a provider call begins. Failed calls still consume
// quota because providers may have accepted the request before a timeout.
export const translationUsage = pgTable("TranslationUsage", {
	requestId: uuid("requestId").primaryKey(),
	providerId: integer("providerId").notNull().references(() => translationProvider.id, { onDelete: "restrict" }),
	contributorId: text("contributorId").references(() => profile.id, { onDelete: "set null" }),
	novelId: integer("novelId").notNull().references(() => novel.id, { onDelete: "cascade" }),
	inputCharacters: integer("inputCharacters").notNull(),
	state: varchar("state", { length: 12 }).notNull().default("RESERVED"),
	createdAt: instant("createdAt").notNull().defaultNow(),
	completedAt: instant("completedAt"),
}, t => [
	index("translation_usage_daily").on(t.providerId, t.createdAt),
	index("translation_usage_contributor_daily").on(t.providerId, t.contributorId, t.createdAt),
	check("translation_usage_characters", sql`${t.inputCharacters} BETWEEN 1 AND 200000`),
	check("translation_usage_state", sql`${t.state} IN ('RESERVED','SUCCEEDED','FAILED')`),
]).enableRLS();

export const novelGlossary = pgTable("NovelGlossary", {
	id: serial("id").primaryKey(),
	novelId: integer("novelId").notNull().references(() => novel.id, { onDelete: "cascade" }),
	sourceTerm: varchar("sourceTerm", { length: 300 }).notNull(),
	preferredTranslation: varchar("preferredTranslation", { length: 300 }).notNull(),
	note: varchar("note", { length: 1000 }),
	updatedBy: text("updatedBy").references(() => profile.id, { onDelete: "set null" }),
	updatedAt: instant("updatedAt").notNull().defaultNow(),
}, t => [
	uniqueIndex("novel_glossary_source").on(t.novelId, t.sourceTerm),
	index("novel_glossary_novel").on(t.novelId),
	check("novel_glossary_nonempty", sql`length(btrim(${t.sourceTerm})) > 0 AND length(btrim(${t.preferredTranslation})) > 0`),
]).enableRLS();

export const libraryEntry = pgTable("LibraryEntry", {
	profileId: text("profileId").notNull().references(() => profile.id, { onDelete: "cascade" }),
	novelId: integer("novelId").notNull().references(() => novel.id, { onDelete: "cascade" }),
	createdAt: instant("createdAt").notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.profileId, t.novelId] })]).enableRLS();

export const readerPreferences = pgTable("ReaderPreferences", {
	profileId: text("profileId").primaryKey().references(() => profile.id, { onDelete: "cascade" }),
	settings: jsonb("settings").$type<import("../reading").Preferences>().notNull(),
	version: integer("version").notNull().default(1),
}).enableRLS();

export const readingProgress = pgTable("ReadingProgress", {
	profileId: text("profileId").notNull().references(() => profile.id, { onDelete: "cascade" }),
	novelId: integer("novelId").notNull().references(() => novel.id, { onDelete: "cascade" }),
	chapterId: integer("chapterId").notNull().references(() => chapter.id, { onDelete: "cascade" }),
	revisionId: integer("revisionId").notNull().references(() => chapterRevision.id, { onDelete: "cascade" }),
	paragraph: integer("paragraph").notNull(),
	anchor: text("anchor").notNull(),
	percent: integer("percent").notNull(),
	version: integer("version").notNull().default(1),
	updatedAt: instant("updatedAt").notNull().defaultNow(),
}, t => [
	primaryKey({ columns: [t.profileId, t.novelId] }),
	check("reading_position_bounds", sql`${t.paragraph} >= 0 AND ${t.percent} BETWEEN 0 AND 100 AND ${t.version} > 0`),
	index("reading_recent").on(t.profileId, t.updatedAt),
]).enableRLS();

// A chapter counts once, including on rereads. Keep activity out of public profiles.
export const readingActivity = pgTable("ReadingActivity", {
	profileId: text("profileId").notNull().references(() => profile.id, { onDelete: "cascade" }),
	chapterId: integer("chapterId").notNull().references(() => chapter.id, { onDelete: "cascade" }),
	lastReadAt: instant("lastReadAt").notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.profileId, t.chapterId] })]).enableRLS();
