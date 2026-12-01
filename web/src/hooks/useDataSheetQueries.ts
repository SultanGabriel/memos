import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { readDataSheetDocument } from "@/components/data-sheet/data-sheet-model";
import { dataSheetServiceClient } from "@/connect";
import type { State } from "@/types/proto/api/common_pb";

const dataSheetListKey = ["data-sheets"] as const;
export const dataSheetKey = (name: string) => ["data-sheet", name] as const;

export function useDataSheets(state: State) {
  return useInfiniteQuery({
    queryKey: [...dataSheetListKey, state],
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) => dataSheetServiceClient.listDataSheets({ state, pageToken: pageParam }, { signal }),
    getNextPageParam: (lastPage) => lastPage.nextPageToken || undefined,
    retry: false,
  });
}

export function useDataSheet(name: string) {
  return useQuery({
    queryKey: dataSheetKey(name),
    queryFn: async ({ signal }) => {
      const sheet = await dataSheetServiceClient.getDataSheet({ name }, { signal });
      return { sheet, document: readDataSheetDocument(sheet.document) };
    },
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
}

export function useCreateDataSheet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => dataSheetServiceClient.createDataSheet({ dataSheet: { title: "Untitled table" } }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: dataSheetListKey }),
  });
}

export function useDeleteDataSheet(name: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => dataSheetServiceClient.deleteDataSheet({ name }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: dataSheetListKey }),
  });
}

export function useUpdateDataSheet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: Parameters<typeof dataSheetServiceClient.updateDataSheet>[0]) => dataSheetServiceClient.updateDataSheet(request),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: dataSheetListKey }),
  });
}
