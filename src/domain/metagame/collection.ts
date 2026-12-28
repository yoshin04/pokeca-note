import type { Event } from "./metagame";
export type CollectionRun = {
  id: string;
  kind: string;
  status: string;
  created_at: string;
  finished_at?: string;
  lease_until?: string;
  failures: { url?: string; reason: string }[];
  summary?: {
    registered?: number;
    duplicates?: number;
    review?: number;
    failures?: number;
    events?: number;
  };
};
export type CollectionCandidate = {
  id: string;
  run_id: string;
  event_id: string;
  label: string;
  status: string;
  issues: string[];
  payload: Event;
  previous?: Event | null;
  cardLists?: number;
  differences?: {
    deckId: string;
    beforeRank: number;
    beforeFamily: string;
    cardsChanged: boolean;
  }[];
  registered: number;
  duplicates: number;
};
export type CollectionState = {
  simulation?: boolean;
  runtime: {
    enabled: boolean;
    last_seen?: string;
    next_planned?: string;
  } | null;
  runs: CollectionRun[];
  candidates: CollectionCandidate[];
  lastSuccess: string | null;
  automationConfigured: boolean;
  manualConfigured: boolean;
};
export interface CollectionClient {
  status(run?: string): Promise<CollectionState>;
  enqueue(
    request: string,
    url?: string,
    retry?: string,
  ): Promise<{ run: string; status: string }>;
  confirm(
    run: string,
    candidates: string[],
    request: string,
  ): Promise<{ status: string; replayed?: boolean }>;
}
