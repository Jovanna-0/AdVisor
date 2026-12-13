# AdVisor

**Clear Vision for Precise Advertising**

**Live Demo:** [advisor-topaz.vercel.app](https://advisor-topaz.vercel.app)

AdVisor turns raw e-commerce clickstream logs into customer personas, cross-sell product pairings, and ready-to-export ad audiences. By default it loads a pre-computed snapshot from the Kaggle *eCommerce Events History in Electronics Store* dataset (617,818 cleaned events across 140,743 customers), and lets you upload your own `.csv` file for live in-browser analysis.

## What's inside

- **Overview (`/`)**: Top-level KPIs (*Total Customers*, *Total Revenue*, *Buyer Rate*, *Likely Buyers*), 4 customer groups (*Casual Browsers*, *Premium Browsers*, *Quick Buyers*, *Top Spenders*), quick links to each analysis view, and top preferred product categories.
- **Customer Personas (`/personas`)**: K-Means vs. Agglomerative Silhouette comparison, 4 persona cards with tailored ad strategies, a 2,000-customer interactive 2D PCA scatter plot, and a metric comparison table.
- **Product Associations (`/associations`)**: Apriori vs. FP-Growth benchmark timings, an interactive Category Pairing Map with a detail inspector (*Lift*, *Confidence*, *Support*, *Leverage*), and a multi-select filterable bundle rules table.
- **Campaign Audiences (`/campaigns`)**: Three ready-to-activate target lists (*High-Intent Retargeting*, *Top Spenders Loyalty*, *Premium Browsers*) with a minimum likelihood slider, automatic cross-sell ad recommendations, CSV export, and a Purchase Likelihood breakdown.
- **Upload Your CSV**: Runs all 6 ML stages locally inside a browser Web Worker (no server upload limits), with a built-in downloadable sample CSV.

## Architecture & tech stack

- **`ml_pipeline/`**: Offline Python pipeline (`pandas`, `numpy`, `scikit-learn`, `mlxtend`, `pyarrow`) that cleans raw events, trains K-Means/Agglomerative clustering, Apriori/FP-Growth association rules, and a class-balanced Random Forest propensity model, then exports compact JSON files to `web/public/data/`.
- **`web/`**: Static Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, and Recharts dashboard deployed on Vercel. Mirrors the full 6-stage pipeline in TypeScript inside a Web Worker for custom CSV uploads.

## Project structure

```text
AdVisor/
├── ml_pipeline/
│   ├── data/
│   │   ├── raw/                     # Place Kaggle events.csv here (gitignored)
│   │   └── processed/               # Intermediate .parquet and metric files (gitignored)
│   ├── src/
│   │   ├── config.py                # Paths, thresholds, and model settings
│   │   ├── preprocessing.py         # Cleaning and customer-level aggregation
│   │   ├── transformation.py        # log1p + Z-score, One-Hot, baskets, target
│   │   ├── clustering.py            # K-Means (k=4), Agglomerative, 2D PCA
│   │   ├── association.py           # Apriori and FP-Growth rules
│   │   ├── classification.py        # Class-balanced Random Forest propensity model
│   │   └── export_json.py           # Exports JSON snapshots to web/public/data/
│   ├── main.py                      # Runs all 6 stages end to end
│   └── requirements.txt
└── web/
    ├── public/
    │   └── data/                    # Pre-computed JSON snapshots tracked in Git
    └── src/
        ├── app/                     # /, /personas, /associations, /campaigns
        ├── components/              # Charts, interactive maps, tables, upload modal
        ├── lib/                     # Types, JSON loader, browser ML engine
        └── workers/                 # Web Worker for client-side CSV analysis
```

## Running locally

### Web dashboard

Pre-computed JSON files are already included in `web/public/data/`, so you can run the dashboard right away:

```bash
cd web
npm install
npm run dev
```

Open `http://localhost:3000`.

### ML pipeline (optional)

1. Download the Kaggle Electronics Store `events.csv` and place it at `ml_pipeline/data/raw/events.csv`.
2. Install Python dependencies and run from `ml_pipeline/`:

```bash
cd ml_pipeline
pip install -r requirements.txt
python main.py
```

Optional flags: `python main.py --from-stage clustering` or `python main.py --only export`.

## Deployment

Deployed on Vercel at [advisor-topaz.vercel.app](https://advisor-topaz.vercel.app). To deploy your own copy, import the repository on Vercel and set the **Root Directory** to `web`.
