import { EnvironmentSummary } from "../environments/EnvironmentSummary";
import { useState } from "react";
import type { StoredRecord } from "../../../application/records/stored-record";
import { pokemonChoices } from "../../../application/pokemonRecords";
import { useServices } from "../../ServicesContext";
function Single({
  id,
  name,
  fallback,
  slot,
}: {
  id?: number;
  name: string;
  fallback: string;
  slot?: string;
}) {
  const { pokemonCatalog } = useServices();
  const path = pokemonCatalog.spritePath(id);
  const [failed, setFailed] = useState<string>();
  return (
    <span className="pokemon-unit">
      {slot && <small className="pokemon-slot">{slot}</small>}
      {path && failed !== path ? (
        <img
          src={path}
          alt={name}
          width="64"
          height="64"
          loading="lazy"
          referrerPolicy="no-referrer"
          crossOrigin="anonymous"
          onError={() => setFailed(path)}
        />
      ) : (
        <span
          className="type-icon"
          role="img"
          aria-label={`${name}（文字表示）`}
        >
          {fallback}
        </span>
      )}
      <small>{name}</small>
    </span>
  );
}
export function PokemonIcon({
  type,
  labels = true,
}: {
  type: StoredRecord;
  labels?: boolean;
}) {
  const choices = pokemonChoices(type);
  return (
    <span className="pokemon-icon">
      {choices.length ? (
        choices.map((p, index) => (
          <Single
            key={p.id}
            id={p.id}
            name={p.name}
            fallback={String(type.icon ?? p.name.slice(0, 1))}
            slot={labels ? (index === 0 ? "メイン" : "サブ") : undefined}
          />
        ))
      ) : (
        <Single
          name="代表未設定"
          fallback={String(type.icon ?? "◈")}
          slot={labels ? "メイン" : undefined}
        />
      )}
      {choices.length < 2 && (
        <span className="pokemon-unit pokemon-empty" aria-hidden="true" />
      )}
    </span>
  );
}

export function DeckDisplay({
  type,
  label,
  environments,
}: {
  type: StoredRecord;
  label?: string;
  environments?: StoredRecord[];
}) {
  return (
    <span className="deck-display">
      <PokemonIcon type={type} />
      <span className="deck-description">
        {label && <small>{label}：</small>}
        <strong>{String(type.name ?? type.family ?? "未設定")}</strong>
        <small>
          {String(type.family ?? "")}
          {type.variant ? ` · ${String(type.variant)}` : ""}
        </small>
        {environments && (
          <EnvironmentSummary
            environment={environments.find(
              (environment) => environment.id === type.environment_id,
            )}
          />
        )}
      </span>
    </span>
  );
}
