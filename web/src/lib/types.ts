export interface TopCategoryItem {
  category: string;
  label: string;
  customer_count: number;
  share_pct: number;
}

export interface OverviewData {
  kpis: {
    total_customers: number;
    total_events: number;
    total_purchases: number;
    total_revenue: number;
    buyer_conversion_rate_pct: number;
    high_intent_retargeting_count: number;
  };
  model_highlights: {
    n_clusters: number;
    kmeans_silhouette: number;
    agglomerative_silhouette: number;
    association_rules_count: number;
    rf_roc_auc: number;
    rf_f1_score: number;
  };
  top_categories: TopCategoryItem[];
}

export interface ClusterPersona {
  cluster: number;
  name: string;
  description: string;
  recommended_action: string;
  customer_count: number;
  customer_share_pct: number;
  avg_views: number;
  avg_carts: number;
  avg_purchases: number;
  avg_spend: number;
  avg_item_price: number;
  top_categories: {
    category: string;
    label: string;
    count: number;
  }[];
}

export interface PcaPoint {
  user_id: string;
  cluster: number;
  x: number;
  y: number;
  views: number;
  spend: number;
}

export interface ClustersData {
  n_clusters: number;
  evaluation_sample_size: number;
  kmeans_silhouette: number;
  agglomerative_silhouette: number;
  personas: ClusterPersona[];
  pca_sample: PcaPoint[];
}

export interface AssociationNode {
  id: string;
  label: string;
  group: string;
  degree: number;
}

export interface AssociationEdge {
  source: string;
  target: string;
  support: number;
  confidence: number;
  lift: number;
}

export interface AssociationRule {
  antecedents: string[];
  consequents: string[];
  antecedent_len: number;
  consequent_len: number;
  support: number;
  confidence: number;
  lift: number;
  leverage: number;
}

export interface AssociationsData {
  benchmark: {
    sessions_analyzed: number;
    unique_categories: number;
    min_support: number;
    frequent_itemsets_count: number;
    apriori_runtime_ms: number;
    fpgrowth_runtime_ms: number;
    algorithms_match: boolean;
  };
  thresholds: {
    min_support: number;
    min_confidence: number;
    min_lift: number;
  };
  total_rules: number;
  graph: {
    nodes: AssociationNode[];
    edges: AssociationEdge[];
  };
  top_rules: AssociationRule[];
}

export interface AudienceCustomer {
  user_id: string;
  cluster: number;
  persona: string;
  preferred_category: string;
  category_label: string;
  recommended_category: string;
  recommended_label: string;
  recommended_lift: number | null;
  recommendation_type: "cross_sell" | "retarget_preferred" | "top_category";
  total_views: number;
  total_sessions: number;
  avg_item_price: number;
  total_spend: number;
  propensity_score: number;
  propensity_tier: "High" | "Medium" | "Low";
}

export interface CampaignAudience {
  title: string;
  goal: string;
  audience_size: number;
  avg_propensity: number;
  avg_views: number;
  avg_item_price: number;
  top_category: string;
  top_category_label: string;
  threshold_counts: Record<string, number>;
  sample_customers: AudienceCustomer[];
}

export interface CampaignsData {
  model_metrics: {
    model: string;
    train_samples: number;
    test_samples: number;
    positive_rate: number;
    accuracy: number;
    precision: number;
    recall: number;
    f1_score: number;
    roc_auc: number;
    pr_auc: number;
    confusion_matrix: {
      tn: number;
      fp: number;
      fn: number;
      tp: number;
    };
    feature_importances: {
      feature: string;
      importance: number;
    }[];
  };
  propensity_tier_counts: {
    High: number;
    Medium: number;
    Low: number;
  };
  audiences: {
    high_intent_retargeting: CampaignAudience;
    vip_loyalty: CampaignAudience;
    high_ticket_window_shoppers: CampaignAudience;
  };
}
