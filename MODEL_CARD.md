# Model Card — Pressed in Time

## Intended use
Assistive digitization of herbarium specimens: extract label fields and predict phenophase, with **mandatory human verification** before any record enters the archive. Not for autonomous scientific publication.

## Phenology model
- **Task:** multi-label classification — flowering / fruiting / budding / vegetative.
- **Backbones compared:** (A) frozen DINOv2 or CLIP features + logistic regression (fast baseline); (B) fine-tuned ConvNeXt-Tiny or ViT-S/16 with multi-label BCE loss, class-balanced sampling, standard augmentation.
- **Training data:** 300–1,000 specimen crops; vision-model prelabels, then **every training label human-verified**. Split by specimen; hold out an entire institution to test generalization.
- **Calibration:** probabilities calibrated (temperature scaling); per-field confidence shown in the UI. Low-confidence predictions are routed to human review by design.
- **Evidence:** Grad-CAM heatmap over reproductive structures, shown as supporting evidence — not proof of model reasoning.

### Metrics to report (gold set, held out)
| Metric | Target to report |
|---|---|
| Per-class precision / recall / F1 | all four classes |
| Macro-F1 | primary quality metric |
| AUROC / AUPRC | ranking quality |
| Expected calibration error | trustworthiness of confidences |
| Coverage–accuracy curve | accuracy as low-confidence cases are routed to humans |

## Label extraction
- **Pipeline:** PaddleOCR text detection → optional structured vision-model pass → deterministic validation (date parsing, GBIF species match) → per-field confidence.
- **Gold set:** 100–200 human-checked sheets.
- **Metrics:** species match accuracy; collection-date exact/fuzzy accuracy; locality extraction accuracy; geocoding success rate + median error distance; phenology macro-F1.
- **Failure modes:** faded/overlapping handwriting, non-English labels, ambiguous historical place names, torn sheets. All route to human review.

## Limitations
- Domain shift across institutions/centuries/specimen preparation styles.
- Small, imbalanced training sets; rare phenophases underperform.
- Grad-CAM can highlight correlated clutter; interpret with care.
- The browser demo runs a seeded pipeline simulation; production numbers come from the backend path (`backend/main.py`, `backend/train_phenology.py`).
