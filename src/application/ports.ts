import type { Row } from "../domain/domain";
export type CopyJob = {
  id: string;
  files: { bucket: string; src: string; dest: string }[];
};
export interface Repository {
  list(table: string): Promise<Row[]>;
  save(table: string, row: Record<string, unknown>): Promise<Row>;
  remove(table: string, id: string): Promise<void>;
  rpc(name: string, args?: Record<string, unknown>): Promise<unknown>;
  localId(): string;
}
export interface ImageStore {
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
  load(): Promise<import("../domain/pokemon").PokemonChoice[]>;
  spritePath(id: unknown): string | undefined;
}
export type CalendarInput = import("../domain/practices").CalendarDisclosure & {
  title: string;
};
export interface AppServices extends Repository, Authentication {
  calendar(input: CalendarInput): { ics: string; google: string };
  pokemonCatalog: PokemonCatalog;
  demo: boolean;
  connected: boolean;
  configurationError: string;
  images: ImageStore;
  imageURL(path: string): Promise<string>;
  abortSnapshot(job: CopyJob): Promise<void>;
  shareSnapshot(source: Row, target: string | null): Promise<string>;
  saveStudy(
    input: Record<string, unknown>,
    previous?: Row,
    refreshDecks?: boolean,
  ): Promise<Row>;
}
