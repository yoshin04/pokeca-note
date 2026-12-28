import type { StudyNotificationReader } from "./notifications/study-notifications";
import type { StoredRecord } from "./records/stored-record";
export type CopyJob = {
  id: string;
  files: { bucket: string; src: string; dest: string }[];
};
export interface Repository {
  list(table: string): Promise<StoredRecord[]>;
  save(table: string, row: Record<string, unknown>): Promise<StoredRecord>;
  remove(table: string, id: string): Promise<void>;
  rpc(name: string, args?: Record<string, unknown>): Promise<unknown>;
  localId(): string;
}
export interface DraftStore {
  read(key: string): Promise<Record<string, unknown> | undefined>;
  write(key: string, value: Record<string, unknown>): Promise<void>;
  clear(key: string): Promise<void>;
}
export interface ImageStore {
  prepareBody?(documentId: string, body: unknown): Promise<unknown>;
  cleanupPending?(documentId: string): Promise<void>;
  signedURL(path: string): Promise<string>;
  copy(
    bucket: string,
    src: string,
    dest: string,
    destinationBucket?: string,
  ): Promise<void>;
  remove(bucket: string, paths: string[]): Promise<void>;
  uploadStudy(documentId: string, file: File): Promise<string>;
  removeStudyImages(documentId: string): Promise<void>;
}
export interface Authentication {
  captureInvite(): string;
  capturePracticeInvite(): string;
  clearPracticeInvite(): void;
  clearInvite(): void;
  finishAuthRedirect(): Promise<void>;
  loginProblem(): Promise<string>;
  signInGoogle(): Promise<void>;
  signOut(): Promise<void>;
  inviteError(): string;
  pendingInvite(): string;
  sessionUser(): Promise<string>;
  watchSession(changed: (id: string) => void): () => void;
  verifiedUser(): Promise<boolean>;
}
export interface PokemonCatalog {
  load(): Promise<
    import("../domain/decks/representative-pokemon").PokemonChoice[]
  >;
  spritePath(id: unknown): string | undefined;
}
export type CalendarInput =
  import("../domain/practices/practice").CalendarDisclosure & {
    title: string;
  };
export interface AppServices
  extends Repository, Authentication, StudyNotificationReader {
  collection: import("../domain/metagame/collection").CollectionClient;
  parseMetagameCSV(input: string): {
    events: import("../domain/metagame/metagame").Event[];
    excluded: number;
  };
  metagameCSVTemplate: string;
  drafts: DraftStore;
  calendar(input: CalendarInput): { ics: string; google: string };
  pokemonCatalog: PokemonCatalog;
  demo: boolean;
  reviewDemo: boolean;
  connected: boolean;
  configurationError: string;
  images: ImageStore;
  imageURL(path: string): Promise<string>;
  abortSnapshot(job: CopyJob): Promise<void>;
  shareSnapshot(source: StoredRecord, target: string | null): Promise<string>;
  deleteStudy(source: StoredRecord): Promise<{ cleanupPending: boolean }>;
  saveStudy(
    input: Record<string, unknown>,
    previous?: StoredRecord,
    refreshDecks?: boolean,
  ): Promise<StoredRecord>;
}
