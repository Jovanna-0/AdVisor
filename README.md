# AdVisor
**Clear vision for precise advertising.**

AdVisor turns raw e-commerce clickstream logs into customer personas, cross-sell product rules, and propensity-scored ad audiences. It is built on the Kaggle *eCommerce Events History in Electronics Store* dataset (~885k events across 5 months).

## Architecture

- **`ml_pipeline/`**: Local Python pipeline (`pandas`, `scikit-learn`, `mlxtend`) that cleans the raw CSV, trains all models, and exports compact JSON artifacts to `web/public/data/`.
- **`web/`**: Static Next.js (App Router) dashboard built for Vercel. Loads the pre-computed JSON snapshot by default, and includes a browser Web Worker so users can upload and analyze their own `.csv` files locally without hitting serverless size or timeout limits.

## Project structure

```text
AdVisor/
├── ml_pipeline/
│   ├── data/
│   │   ├── raw/                     # Place Kaggle events.csv here (gitignored)
│   │   └── processed/               # Intermediate .parquet and metric files
│   ├── src/
│   │   ├── config.py                # Paths, thresholds, and model settings
│   │   ├── preprocessing.py         # Cleaning and customer-level aggregation
│   │   ├── transformation.py        # log1p + Z-score, One-Hot, baskets, target
│   │   ├── clustering.py            # K-Means (k=4), Agglomerative, 2D PCA
│   │   ├── association.py           # Apriori and FP-Growth rules
│   │   ├── classification.py        # Class-balanced Random Forest propensity model
│   │   └── export_json.py           # Exports JSON files to web/public/data/
│   ├── main.py                      # Runs all 6 stages end to end
│   └── requirements.txt
└── web/
    ├── public/data/                 # Pre-computed JSON artifacts tracked in Git
    └── src/
        ├── app/                     # /, /personas, /associations, /campaigns
        ├── components/              # Charts, sortable tables, upload modal, app shell
        ├── lib/                     # Types, JSON loader, browser ML engine
        └── workers/                 # Web Worker for live client-side CSV analysis
```

## Running the ML pipeline

1. Download the Kaggle Electronics Store `events.csv` and place it at `ml_pipeline/data/raw/events.csv`.
2. Install Python dependencies and run the pipeline from `ml_pipeline/`:

```bash
cd ml_pipeline
pip install -r requirements.txt
python main.py
```

Optional flags: `python main.py --from-stage clustering` or `python main.py --only export`.

## Running the web dashboard

```bash
cd web
npm install
npm run dev
```

Open `http://localhost:3000` to view all four pages:

- **`/` (Overview)**: Top-level KPIs, 4 customer groups (*Casual Browsers*, *Premium Browsers*, *Quick Buyers*, *Top Spenders*), quick navigation cards, and top preferred categories.
- **`/personas` (Customer Personas)**: K-Means vs Agglomerative Silhouette comparison, 4 persona cards with ad strategies, a 2,000-point Canvas 2D PCA scatter plot, and cluster metric table.
- **`/associations` (Product Associations)**: Apriori vs FP-Growth timings, interactive Category Pairing Map with inspector panel, and multi-select filterable bundle rules table.
- **`/campaigns` (Campaign Audiences)**: Ready-to-activate audience tabs with likelihood threshold slider, automatic cross-sell ad item recommendations, one-click CSV export, and Purchase Likelihood breakdown.

To deploy on Vercel, connect the repository and set the **Root Directory** to `web`.
