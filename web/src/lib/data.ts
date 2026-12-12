import { readFile } from "node:fs/promises";
import path from "node:path";
import type {
  AssociationsData,
  CampaignsData,
  ClustersData,
  OverviewData,
} from "./types";

const DATA_DIR = path.join(process.cwd(), "public", "data");

async function readJsonArtifact<T>(filename: string): Promise<T> {
  const fullPath = path.join(DATA_DIR, filename);
  const raw = await readFile(fullPath, "utf-8");
  return JSON.parse(raw) as T;
}

export function getOverviewData(): Promise<OverviewData> {
  return readJsonArtifact<OverviewData>("overview.json");
}

export function getClustersData(): Promise<ClustersData> {
  return readJsonArtifact<ClustersData>("clusters.json");
}

export function getAssociationsData(): Promise<AssociationsData> {
  return readJsonArtifact<AssociationsData>("associations.json");
}

export function getCampaignsData(): Promise<CampaignsData> {
  return readJsonArtifact<CampaignsData>("campaigns.json");
}
