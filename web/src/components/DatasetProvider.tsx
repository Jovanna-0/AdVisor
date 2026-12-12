"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import type {
  AssociationsData,
  CampaignsData,
  ClustersData,
  OverviewData,
} from "@/lib/types";
import type { PipelineBundle } from "@/lib/ml/runPipeline";
import { UploadCsvModal } from "./UploadCsvModal";

export interface DefaultDatasets {
  overview: OverviewData;
  clusters: ClustersData;
  associations: AssociationsData;
  campaigns: CampaignsData;
}

interface DatasetContextValue extends DefaultDatasets {
  datasetId: string;
  isCustom: boolean;
  customMeta: PipelineBundle["meta"] | null;
  openUploadModal: () => void;
  resetToDefault: () => void;
}

const DatasetContext = createContext<DatasetContextValue | null>(null);

export function DatasetProvider({
  initialData,
  children,
}: {
  initialData: DefaultDatasets;
  children: React.ReactNode;
}) {
  const [customBundle, setCustomBundle] = useState<PipelineBundle | null>(null);
  const [datasetCounter, setDatasetCounter] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);

  const openUploadModal = useCallback(() => setModalOpen(true), []);

  const resetToDefault = useCallback(() => {
    setCustomBundle(null);
    setDatasetCounter((n) => n + 1);
  }, []);

  const handleComplete = useCallback((bundle: PipelineBundle) => {
    setCustomBundle(bundle);
    setDatasetCounter((n) => n + 1);
    setModalOpen(false);
  }, []);

  const value = useMemo<DatasetContextValue>(() => {
    const active = customBundle ?? initialData;
    return {
      overview: active.overview,
      clusters: active.clusters,
      associations: active.associations,
      campaigns: active.campaigns,
      datasetId: customBundle ? `custom-${datasetCounter}` : `default-${datasetCounter}`,
      isCustom: customBundle !== null,
      customMeta: customBundle?.meta ?? null,
      openUploadModal,
      resetToDefault,
    };
  }, [customBundle, initialData, datasetCounter, openUploadModal, resetToDefault]);

  return (
    <DatasetContext.Provider value={value}>
      {children}
      <UploadCsvModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onComplete={handleComplete}
      />
    </DatasetContext.Provider>
  );
}

export function useDataset(): DatasetContextValue {
  const ctx = useContext(DatasetContext);
  if (!ctx) {
    throw new Error("useDataset must be used inside DatasetProvider");
  }
  return ctx;
}
