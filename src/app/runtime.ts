import { createCollectionClient } from "../infrastructure/metagame/collectionClient";
import {
  csvAdapter,
  csvTemplate,
} from "../infrastructure/metagame/importAdapters";
import { drafts } from "../infrastructure/drafts";
import { practiceCalendar } from "../infrastructure/calendarExport";
import { createClient } from "@supabase/supabase-js";
import type { AppServices } from "../application/ports";
import { createStudyUseCases } from "../application/studies";
import { createAuth } from "../infrastructure/auth";
import { authConfiguration } from "../infrastructure/authConfig";
import { createDemoRepository } from "../infrastructure/demoRepository";
import { createImages } from "../infrastructure/images";
import { createPokemonCatalog } from "../infrastructure/pokemonCatalog";
import { createSupabaseRepository } from "../infrastructure/supabaseRepository";
const mode = import.meta.env.VITE_DATA_MODE ?? "demo";
if (!["demo", "supabase"].includes(mode))
  throw Error("VITE_DATA_MODEはdemoまたはsupabaseです");
const demo = mode === "demo";
const reviewDemo = demo && import.meta.env.VITE_REVIEW_DEMO === "1";
const configurationError = demo
  ? ""
  : authConfiguration(
      import.meta.env.VITE_SUPABASE_URL,
      import.meta.env.VITE_SUPABASE_ANON_KEY,
    );
export const db =
  demo || configurationError
    ? null
    : createClient(
        import.meta.env.VITE_SUPABASE_URL!,
        import.meta.env.VITE_SUPABASE_ANON_KEY!,
        {
          auth: {
            flowType: "pkce",
            detectSessionInUrl: false,
            persistSession: true,
            autoRefreshToken: true,
          },
        },
      );

const repository = db
  ? createSupabaseRepository(db)
  : createDemoRepository(demo, configurationError, reviewDemo);
const images = createImages(db, repository.localId);
export const services: AppServices = {
  collection: createCollectionClient(db, repository, demo),
  parseMetagameCSV: csvAdapter.parse,
  metagameCSVTemplate: csvTemplate,
  drafts,
  calendar: practiceCalendar,
  pokemonCatalog: reviewDemo
    ? { load: async () => [], spritePath: () => undefined }
    : createPokemonCatalog(import.meta.env.DEV),
  ...repository,
  ...createAuth(db, demo, configurationError),
  ...createStudyUseCases(repository, images, demo),
  imageURL: images.signedURL,
  images,
  demo,
  reviewDemo,
  connected: Boolean(db),
  configurationError,
};
