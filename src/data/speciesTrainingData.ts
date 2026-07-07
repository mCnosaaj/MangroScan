export interface TargetSpeciesTrainingClass {
  scientificName: string;
  commonName: string;
  localName: string;
  color: string;
  annotationCue: string;
  identifyingMarks: string[];
  classIndex: number;
  minimumImages: number;
  minimumObjects: number;
  aliases: string[];
}

export const TARGET_SPECIES: TargetSpeciesTrainingClass[] = [
  {
    scientificName: "Avicennia marina",
    commonName: "Grey mangrove",
    localName: "Bungalon / Api-api / Miapi",
    color: "#16704d",
    annotationCue: "Confirm with roots or leaf underside when possible; canopy-only IDs should be sent for field review.",
    identifyingMarks: [
      "Pencil-like pneumatophores / breathing roots around the trunk, not stilt roots",
      "Opposite, thick leaves: glossy green above and pale, silvery, or greyish underneath",
      "Smooth light-grey to whitish bark that may flake in thin brittle pieces",
      "Small white, cream, or golden-yellow flowers in small clusters",
      "Open grey-green crown; often a pioneer on muddy intertidal flats",
      "Best evidence: root field plus close-up of the pale leaf underside",
    ],
    classIndex: 0,
    minimumImages: 120,
    minimumObjects: 400,
    aliases: ["avicennia marina", "avicennia", "bungalon", "api-api", "api api", "miapi", "grey mangrove", "gray mangrove"],
  },
  {
    scientificName: "Bruguiera gymnorhiza",
    commonName: "Large-leafed orange mangrove",
    localName: "Pototan / Busain",
    color: "#128ba0",
    annotationCue: "Look for knee roots, large glossy leaves, and reddish flower or propagule evidence before confirming.",
    identifyingMarks: [
      "Knee-like or looped breathing roots; short prop roots rather than tall stilt roots",
      "Large glossy elliptic to obovate leaves, often 5-15 cm long",
      "Solitary hanging flowers with pinkish-green to reddish-brown calyx and pale petals that brown with age",
      "Turbinate fruit and straight spindle or cigar-shaped hypocotyl/propagule",
      "Reddish-brown, light-brown, or grey-brown bark",
      "Usually middle or inner mangrove zones, often on less exposed intertidal mud-flats or estuaries",
    ],
    classIndex: 1,
    minimumImages: 120,
    minimumObjects: 400,
    aliases: ["bruguiera gymnorhiza", "bruguiera gymnorrhiza", "bruguiera", "pototan", "busain", "large-leafed orange mangrove"],
  },
  {
    scientificName: "Rhizophora apiculata",
    commonName: "Tall-stilt mangrove",
    localName: "Bakhaw lalaki",
    color: "#e4b75b",
    annotationCue: "Prioritize strong stilt/prop-root evidence; separate true crowns from root or shadow gaps.",
    identifyingMarks: [
      "Prominent stilt roots and aerial prop roots descending from trunk or branches",
      "Opposite leathery leaves; close-ups should capture the leaf tip and leaf base",
      "Long, pointed, cylindrical propagules / hypocotyls",
      "Dark grey to brown bark on mature trunks",
      "Common on wet muddy or silty tidal mangrove zones and channel edges",
      "Can be confused with other Rhizophora; roots plus propagules are the strongest evidence",
    ],
    classIndex: 2,
    minimumImages: 120,
    minimumObjects: 400,
    aliases: ["rhizophora apiculata", "rhizophora", "bakawan lalaki", "bakhaw lalaki", "tall-stilt mangrove"],
  },
  {
    scientificName: "Sonneratia alba",
    commonName: "Mangrove apple",
    localName: "Pagatpat",
    color: "#8d6e63",
    annotationCue: "Seaward trees need root, flower, fruit, or habitat evidence; mark edge-touching crowns as truncated.",
    identifyingMarks: [
      "Thick blunt or finger-like pneumatophores, usually stouter than Avicennia pencil roots",
      "Rounded to obovate leaves on a seaward or creek-side crown",
      "White flowers with many stamens, often with pinkish color at the base",
      "Round, flattened, dark-green fruit that may reach about 5 cm long",
      "Cracked to fissured brownish bark that can turn grey below the tidal mark",
      "Common on sheltered sandy seashores, tidal creeks, and seaward mangrove edges",
    ],
    classIndex: 3,
    minimumImages: 120,
    minimumObjects: 400,
    aliases: ["sonneratia alba", "sonneratia", "pagatpat", "mangrove apple"],
  },
];

export const TARGET_SPECIES_LABELS = TARGET_SPECIES.map((species) => species.scientificName);
export const NON_MANGROVE_LABEL = "Non-mangrove";
export const TRAINING_CLASS_NAMES = [...TARGET_SPECIES_LABELS, NON_MANGROVE_LABEL];

export const AI_DATASET_REQUIREMENTS = {
  minimumLabelsPerSpecies: 400,
  minimumApprovedPerSpecies: 100,
  minimumGroundTruthPerSpecies: 50,
  reliableLabelsPerSpecies: 800,
  recommendedLabelsPerSpecies: 1500,
  trainSplit: 70,
  validSplit: 15,
  testSplit: 15,
  productionMap50: 0.85,
  productionPrecision: 0.8,
  productionRecall: 0.8,
  productionF1: 0.8,
} as const;

export function targetSpeciesFromLabel(label: string): TargetSpeciesTrainingClass | undefined {
  const normalized = label.toLowerCase().replaceAll("_", " ").replaceAll("-", " ").trim();
  return TARGET_SPECIES.find((species) =>
    species.aliases.some((alias) => normalized.includes(alias)),
  );
}
