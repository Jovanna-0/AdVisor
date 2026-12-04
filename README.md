# AdVisor
**Clear vision for precise advertising.**

An end-to-end e-commerce customer segmentation and targeted advertising pipeline built on the Kaggle *eCommerce Events History in Electronics Store* dataset.

## Architecture
- **`ml_pipeline/`** — Local Python pipeline implementing K-Means, Agglomerative Hierarchical Clustering, Apriori, FP-Growth, and Random Forest. Exports lightweight JSON artifacts.
- **`web/`** — Next.js dashboard deployed on Vercel for visualizing customer personas, product association graphs, and campaign audience lists.