# Species classification training workspace

This workspace is exclusively for `species_classifier` models. It must not be used to
claim tree-detection, canopy-height, or age-model performance.

Before training, document the dataset source and license in `DATASET_LICENSE.md`, run the
inventory script, inspect invalid and duplicate files, normalize class labels, and create
a deterministic 70/15/15 split. Training and evaluation results remain development
artifacts until independently validated and registered in Supabase.

Expected stages: inventory, label normalization, duplicate/invalid-image detection,
distribution report, split generation, transfer learning, fine-tuning, evaluation,
confusion matrix, per-class precision/recall/F1, export, and model-version registration.
