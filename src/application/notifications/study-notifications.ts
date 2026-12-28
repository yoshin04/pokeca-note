import type { StoredRecord } from "../records/stored-record";
export const notificationPageSize = 50;
export type NotificationCursor = { createdAt: string; id: string };
export type StudyNotification = {
  id: string;
  documentId: string;
  threadId: string;
  commentId: string;
  documentTitle: string;
  practiceTitle?: string;
  kind: "comment" | "reply";
  createdAt: string;
  readAt: string | null;
};
export type NotificationPage = {
  items: StudyNotification[];
  next?: NotificationCursor;
};
export type NotificationTarget = Pick<
  StudyNotification,
  "documentId" | "threadId" | "commentId"
> & { replyId?: string };
export type NotificationConversation =
  | {
      status: "available";
      document: StoredRecord;
      thread: StoredRecord;
      comment?: StoredRecord;
      reply?: StoredRecord;
    }
  | { status: "unavailable"; document?: StoredRecord };
export type NotificationView = {
  target: NotificationTarget;
  conversation: NotificationConversation;
};
export type ThreadCommentPage = { items: StoredRecord[]; next?: string };
export interface StudyNotificationReader {
  /** Returns min(visible unread count,100); 100 means 100 or more. */
  unreadNotificationCount(userId: string): Promise<number>;
  studyNotifications(query: {
    userId: string;
    onlyUnread: boolean;
    before?: NotificationCursor;
  }): Promise<NotificationPage>;
  notificationConversation(
    target: NotificationTarget,
  ): Promise<NotificationConversation>;
  threadComments(query: {
    threadId: string;
    before?: string;
  }): Promise<ThreadCommentPage>;
}
