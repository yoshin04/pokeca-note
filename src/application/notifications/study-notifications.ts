import type { StoredRecord } from "../records/stored-record";
export const notificationPageSize = 50;
export type NotificationCursor = { createdAt: string; id: string };
export type StudyNotification = {
  id: string;
  documentId: string;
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
export interface StudyNotificationReader {
  studyNotifications(query: {
    userId: string;
    onlyUnread: boolean;
    before?: NotificationCursor;
  }): Promise<NotificationPage>;
  notificationStudy(documentId: string): Promise<StoredRecord>;
}
