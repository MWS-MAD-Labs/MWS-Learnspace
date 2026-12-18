// The religions Central keeps for a student; the server's.
export enum Religion {
  ISLAM = "ISLAM",
  PROTESTANTISM = "PROTESTANTISM",
  CATHOLICISM = "CATHOLICISM",
  HINDUISM = "HINDUISM",
  BUDDHISM = "BUDDHISM",
  CONFUCIANISM = "CONFUCIANISM",
  OTHER = "OTHER",
}

// The name a subject written per religion takes for a student of that religion.
export const RELIGION_LABEL: Record<Religion, string> = {
  [Religion.ISLAM]: "Islamic",
  [Religion.PROTESTANTISM]: "Christian",
  [Religion.CATHOLICISM]: "Catholic",
  [Religion.HINDUISM]: "Hindu",
  [Religion.BUDDHISM]: "Buddhist",
  [Religion.CONFUCIANISM]: "Confucian",
  [Religion.OTHER]: "Religion",
};

// Other takes the name Central keeps for it, when there is one.
export const religionLabel = (religion: Religion, other: string | null | undefined) => (religion === Religion.OTHER && other?.trim() ? other.trim() : RELIGION_LABEL[religion]);
