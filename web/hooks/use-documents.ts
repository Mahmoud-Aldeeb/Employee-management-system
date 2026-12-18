import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { saveDocumentFile } from "@/lib/documents";
import type { DocumentType, EmployeeDocument } from "@/types";

export const DOCUMENTS_KEY = ["documents"] as const;

export interface UploadDocumentInput {
  /** Omitted when an employee attaches a file to their own record. */
  employeeId?: string;
  file: File;
  type: DocumentType;
  title?: string;
}

async function listDocuments(path: string) {
  const { data } = await api.get<{ data: EmployeeDocument[] }>(path);
  return data.data;
}

export function useEmployeeDocuments(employeeId: string | null, enabled = true) {
  return useQuery({
    queryKey: [...DOCUMENTS_KEY, "employee", employeeId],
    queryFn: async () => listDocuments(`/employees/${employeeId}/documents`),
    enabled: enabled && employeeId !== null,
  });
}

export function useMyDocuments(enabled = true) {
  return useQuery({
    queryKey: [...DOCUMENTS_KEY, "mine"],
    queryFn: async () => listDocuments("/documents/mine"),
    enabled,
  });
}

export function useUploadDocument() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ employeeId, file, type, title }: UploadDocumentInput) => {
      const form = new FormData();
      form.append("file", file);
      form.append("type", type);
      if (title) form.append("title", title);

      const path = employeeId
        ? `/employees/${employeeId}/documents`
        : "/documents/mine";
      await api.post(path, form);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: DOCUMENTS_KEY }),
  });
}

export function useDeleteDocument() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      employeeId,
      documentId,
    }: {
      employeeId?: string;
      documentId: string;
    }) => {
      const path = employeeId
        ? `/employees/${employeeId}/documents/${documentId}`
        : `/documents/mine/${documentId}`;
      await api.delete(path);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: DOCUMENTS_KEY }),
  });
}

export function useDownloadDocument() {
  return useMutation({
    mutationFn: async (file: EmployeeDocument) => {
      await saveDocumentFile(async (url) => {
        const { data } = await api.get<Blob>(url, { responseType: "blob" });
        return data;
      }, file);
    },
  });
}
