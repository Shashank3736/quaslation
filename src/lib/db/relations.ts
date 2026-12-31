import { relations } from "drizzle-orm/relations";
import { novel, volume, richText, chapter, comment, profile, archivedComment, teamInvite, novelAssignment, chapterRevision, revisionReview, chapterRelease, releaseEvent, notificationDelivery, novelFollow, notification, novelGlossary, translationProvider, translationUsage, profileVisibility, novelFavorite, commentReaction, review, communityReport, moderationAction, catalogTerm, novelTerm, novelCredit, novelSource, staffPick } from "./schema";

export const volumeRelations = relations(volume, ({one, many}) => ({
	novel: one(novel, {
		fields: [volume.novelId],
		references: [novel.id]
	}),
	chapters: many(chapter),
}));

export const novelRelations = relations(novel, ({one, many}) => ({
	terms: many(novelTerm),
	credits: many(novelCredit),
	sources: many(novelSource),
	staffPick: one(staffPick),
	glossary: many(novelGlossary),
	translationUsage: many(translationUsage),
	follows: many(novelFollow),
	notifications: many(notification),
	volumes: many(volume),
	richText: one(richText, {
		fields: [novel.richTextId],
		references: [richText.id]
	}),
	chapters: many(chapter),
	comments: many(comment),
	archivedComments: many(archivedComment),
	teamInvites: many(teamInvite),
	assignments: many(novelAssignment),
}));

export const catalogTermRelations = relations(catalogTerm, ({ many }) => ({ novels: many(novelTerm) }));
export const novelTermRelations = relations(novelTerm, ({ one }) => ({
	novel: one(novel, { fields: [novelTerm.novelId], references: [novel.id] }),
	term: one(catalogTerm, { fields: [novelTerm.termId], references: [catalogTerm.id] }),
}));
export const novelCreditRelations = relations(novelCredit, ({ one }) => ({
	novel: one(novel, { fields: [novelCredit.novelId], references: [novel.id] }),
}));
export const novelSourceRelations = relations(novelSource, ({ one }) => ({
	novel: one(novel, { fields: [novelSource.novelId], references: [novel.id] }),
}));
export const staffPickRelations = relations(staffPick, ({ one }) => ({
	novel: one(novel, { fields: [staffPick.novelId], references: [novel.id] }),
	admin: one(profile, { fields: [staffPick.addedBy], references: [profile.id] }),
}));

export const archivedCommentRelations = relations(archivedComment, ({one}) => ({
	novel: one(novel, {
		fields: [archivedComment.novelId],
		references: [novel.id]
	}),
}));

export const richTextRelations = relations(richText, ({many}) => ({
	novels: many(novel),
	chapters: many(chapter),
}));

export const chapterRelations = relations(chapter, ({one, many}) => ({
	release: one(chapterRelease),
	events: many(releaseEvent),
	comments: many(comment),
	revisions: many(chapterRevision),
	novel: one(novel, {
		fields: [chapter.novelId],
		references: [novel.id]
	}),
	richText: one(richText, {
		fields: [chapter.richTextId],
		references: [richText.id]
	}),
	volume: one(volume, {
		fields: [chapter.volumeId],
		references: [volume.id]
	}),
}));
export const profileRelations = relations(profile, ({one, many}) => ({
	visibility: one(profileVisibility, { fields: [profile.id], references: [profileVisibility.profileId] }),
	favorites: many(novelFavorite),
	commentReactions: many(commentReaction),
	novelReviews: many(review),
	reportsFiled: many(communityReport, { relationName: "reporter" }),
	reportsResolved: many(communityReport, { relationName: "resolver" }),
	moderationActions: many(moderationAction, { relationName: "moderator" }),
	translationUsage: many(translationUsage),
	follows: many(novelFollow),
	notifications: many(notification),
	assignments: many(novelAssignment),
	revisions: many(chapterRevision),
	reviews: many(revisionReview),
	comments: many(comment),
}));

export const glossaryRelations = relations(novelGlossary, ({ one }) => ({
	novel: one(novel, { fields: [novelGlossary.novelId], references: [novel.id] }),
	editor: one(profile, { fields: [novelGlossary.updatedBy], references: [profile.id] }),
}));

export const translationProviderRelations = relations(translationProvider, ({ many }) => ({
	usage: many(translationUsage),
}));

export const translationUsageRelations = relations(translationUsage, ({ one }) => ({
	provider: one(translationProvider, { fields: [translationUsage.providerId], references: [translationProvider.id] }),
	contributor: one(profile, { fields: [translationUsage.contributorId], references: [profile.id] }),
	novel: one(novel, { fields: [translationUsage.novelId], references: [novel.id] }),
}));

export const commentRelations = relations(comment, ({one, many}) => ({
	chapter: one(chapter, { fields: [comment.chapterId], references: [chapter.id] }),
	novel: one(novel, {
		fields: [comment.novelId],
		references: [novel.id]
	}),
	user: one(profile, {
		fields: [comment.userId],
		references: [profile.id]
	}),
	parent: one(comment, { fields: [comment.parentId], references: [comment.id], relationName: "commentThread" }),
	replies: many(comment, { relationName: "commentThread" }),
	reactions: many(commentReaction),
}));

export const profileVisibilityRelations = relations(profileVisibility, ({ one }) => ({
	profile: one(profile, { fields: [profileVisibility.profileId], references: [profile.id] }),
}));
export const favoriteRelations = relations(novelFavorite, ({ one }) => ({
	novel: one(novel, { fields: [novelFavorite.novelId], references: [novel.id] }),
	profile: one(profile, { fields: [novelFavorite.profileId], references: [profile.id] }),
}));
export const reactionRelations = relations(commentReaction, ({ one }) => ({
	comment: one(comment, { fields: [commentReaction.commentId], references: [comment.id] }),
	profile: one(profile, { fields: [commentReaction.profileId], references: [profile.id] }),
}));
export const novelReviewRelations = relations(review, ({ one }) => ({
	novel: one(novel, { fields: [review.novelId], references: [novel.id] }),
	profile: one(profile, { fields: [review.profileId], references: [profile.id] }),
}));
export const reportRelations = relations(communityReport, ({ one, many }) => ({
	reporter: one(profile, { fields: [communityReport.reporterId], references: [profile.id], relationName: "reporter" }),
	resolver: one(profile, { fields: [communityReport.resolvedBy], references: [profile.id], relationName: "resolver" }),
	actions: many(moderationAction),
}));
export const moderationActionRelations = relations(moderationAction, ({ one }) => ({
	actor: one(profile, { fields: [moderationAction.actorId], references: [profile.id], relationName: "moderator" }),
	report: one(communityReport, { fields: [moderationAction.reportId], references: [communityReport.id] }),
}));

export const inviteRelations = relations(teamInvite, ({ one }) => ({
	novel: one(novel, { fields: [teamInvite.novelId], references: [novel.id] }),
	inviter: one(profile, { fields: [teamInvite.invitedBy], references: [profile.id], relationName: "inviter" }),
	recipient: one(profile, { fields: [teamInvite.acceptedBy], references: [profile.id], relationName: "recipient" }),
	revoker: one(profile, { fields: [teamInvite.revokedBy], references: [profile.id], relationName: "revoker" }),
}));

export const assignmentRelations = relations(novelAssignment, ({ one }) => ({
	novel: one(novel, { fields: [novelAssignment.novelId], references: [novel.id] }),
	profile: one(profile, { fields: [novelAssignment.profileId], references: [profile.id] }),
	invite: one(teamInvite, { fields: [novelAssignment.inviteId], references: [teamInvite.id] }),
}));

export const revisionRelations = relations(chapterRevision, ({ one }) => ({
	chapter: one(chapter, { fields: [chapterRevision.chapterId], references: [chapter.id] }),
	review: one(revisionReview),
	author: one(profile, { fields: [chapterRevision.authorId], references: [profile.id] }),
}));

export const reviewRelations = relations(revisionReview, ({ one }) => ({
	revision: one(chapterRevision, { fields: [revisionReview.revisionId], references: [chapterRevision.id] }),
	reviewer: one(profile, { fields: [revisionReview.reviewerId], references: [profile.id] }),
}));

export const releaseRelations = relations(chapterRelease, ({ one }) => ({
	chapter: one(chapter, { fields: [chapterRelease.chapterId], references: [chapter.id] }),
}));
export const eventRelations = relations(releaseEvent, ({ one, many }) => ({
	chapter: one(chapter, { fields: [releaseEvent.chapterId], references: [chapter.id] }),
	deliveries: many(notificationDelivery),
}));
export const deliveryRelations = relations(notificationDelivery, ({ one }) => ({
	event: one(releaseEvent, { fields: [notificationDelivery.eventId], references: [releaseEvent.id] }),
}));
export const followRelations = relations(novelFollow, ({ one }) => ({
	novel: one(novel, { fields: [novelFollow.novelId], references: [novel.id] }),
	profile: one(profile, { fields: [novelFollow.profileId], references: [profile.id] }),
}));
export const notificationRelations = relations(notification, ({ one }) => ({
	novel: one(novel, { fields: [notification.novelId], references: [novel.id] }),
	profile: one(profile, { fields: [notification.profileId], references: [profile.id] }),
}));
