import { hideImgInvisible } from "../../components/dom-handlers";

export interface CharacterCardData {
  id: string;
  name: string;
  elo?: number;
  image?: string;
}

interface CharacterCardProps extends CharacterCardData {
  selected: boolean;
  onSelect: (id: string) => void;
}

export function CharacterCard({ id, name, elo, image, selected, onSelect }: CharacterCardProps) {
  return (
    <button
      type="button"
      className={selected ? "character-card is-selected" : "character-card"}
      data-character={id}
      role="radio"
      aria-checked={selected ? "true" : "false"}
      onClick={() => onSelect(id)}
    >
      <span className="character-card-avatar">
        <img src={"images/" + (image || id) + ".svg"} alt="" onError={hideImgInvisible} />
      </span>
      <span className="character-card-name">{name}</span>
      <span className="character-card-elo">{elo != null ? elo + " Elo" : "Elo segera"}</span>
      <span className="character-card-check" aria-hidden="true">✓</span>
    </button>
  );
}
