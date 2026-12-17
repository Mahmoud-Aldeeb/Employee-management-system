import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { saveBlob } from "@/lib/download";
import { invalidateAppData } from "@/lib/invalidate";
import type { EmployeeImportPreview, EmployeeImportResult } from "@/types";

export const EMPLOYEE_IMPORT_KEY = ["employees", "import"] as const;
export const TEMPLATE_FILE_NAME = "employee-import-template.xlsx";

/** Reads a sheet and reports what importing it would do, writing nothing. */
export function usePreviewEmployeeImport() {
  return useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file);

      const { data } = await api.post<EmployeeImportPreview>(
        "/employees/import/preview",
        form,
      );
      return data;
    },
  });
}

/** Writes the rows of a previewed sheet, all of them or none. */
export function useCommitEmployeeImport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      batchId,
      sendInvitations,
    }: {
      batchId: string;
      sendInvitations: boolean;
    }) => {
      const { data } = await api.post<EmployeeImportResult>(
        "/employees/import/commit",
        { batchId, sendInvitations },
      );
      return data;
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}

/** Saves the empty sheet an import reads. */
export function useImportTemplate() {
  return useMutation({
    mutationFn: async () => {
      const { data } = await api.get<Blob>("/employees/import/template", {
        responseType: "blob",
      });
      saveBlob(data, TEMPLATE_FILE_NAME);
    },
  });
}
