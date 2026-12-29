"""Train / evaluate the phenology classifier.

Multi-label (flower, fruit, bud, vegetative) on pressed-specimen crops.
Protocol (fixed before training — see METHODS.md):
  1. Data: 300-1000 specimen crops, VLM-prelabelled then HUMAN-verified.
  2. Split by specimen; hold out an entire institution for generalization.
  3. Baselines: (a) frozen DINOv2/CLIP features + logistic regression,
                (b) fine-tuned ConvNeXt-Tiny or ViT-S/16, BCE loss.
  4. Report per-class P/R/F1, macro-F1, AUROC/AUPRC, calibration error,
     and a coverage-accuracy curve (accuracy vs confidence threshold) —
     low-confidence predictions are routed to humans, by design.
  5. Export Grad-CAM overlays for the Scan Lab evidence view.

Usage:
    python train_phenology.py --data ../data/labels.csv --out ../artifacts/
"""
from __future__ import annotations
import argparse, json, os

LABELS = ["flowering", "fruiting", "budding", "vegetative"]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--out", default="artifacts")
    ap.add_argument("--epochs", type=int, default=30)
    ap.add_argument("--backbone", default="convnext_tiny")
    args = ap.parse_args()

    try:
        import pandas as pd
        import timm
        import torch
        from torch.utils.data import DataLoader, Dataset
    except ImportError as exc:
        raise SystemExit(
            f"Missing ML deps ({exc}). Install: pip install torch timm pandas scikit-learn pillow"
        )

    print(f"[plan] backbone={args.backbone} epochs={args.epochs} labels={LABELS}")
    print("[plan] 1) load human-verified labels, split by specimen + held-out institution")
    print("[plan] 2) baseline A: frozen DINOv2/CLIP features + logistic regression")
    print("[plan] 3) baseline B: fine-tune backbone, multi-label BCE, class-balanced sampling")
    print("[plan] 4) calibrate probabilities; emit coverage-accuracy curve")
    print("[plan] 5) export Grad-CAM overlays + model card metrics to", args.out)
    os.makedirs(args.out, exist_ok=True)
    with open(os.path.join(args.out, "training_plan.json"), "w") as fh:
        json.dump(vars(args) | {"labels": LABELS, "status": "scaffold — run with verified labels"}, fh, indent=2)
    print("Scaffold written. Run with real verified labels to train.")


if __name__ == "__main__":
    main()
