import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useInfiniteList } from "@/hooks/use-infinite-list";
import { api } from "@/lib/api";
import { saveBlob } from "@/lib/download";
import { payslipFileName, payslipsFileName } from "@/lib/payroll";
import type { Employee, Payslip, SalaryComponent } from "@/types";
import { invalidateAppData } from "@/lib/invalidate";

export const PAYSLIPS_KEY = ["payslips"] as const;

type RawPayslip = Omit<Payslip, "employeeId"> & {
  employeeId: string | Employee;
};

export interface PayslipInput {
  employeeId: string;
  month: number;
  year: number;
  basicSalary: number;
  /** The salary's named lines, each with its own amount or share of basic. */
  components?: SalaryComponent[];
}

function normalize(payslip: RawPayslip): Payslip {
  const { employeeId } = payslip;
  if (typeof employeeId === "string") return { ...payslip, employeeId };
  return {
    ...payslip,
    employeeId: employeeId._id,
    employee: payslip.employee ?? employeeId,
  };
}

export function usePayslipList(search: string) {
  const term = search.trim();

  return useInfiniteList<Payslip>({
    queryKey: PAYSLIPS_KEY,
    path: "/payslips",
    params: term ? { search: term } : undefined,
  });
}

export function usePayslip(id: string) {
  return useQuery({
    queryKey: [...PAYSLIPS_KEY, id],
    queryFn: async () => {
      const { data } = await api.get<RawPayslip>(`/payslips/${id}`);
      return normalize(data);
    },
    retry: false,
  });
}

export function useCreatePayslip() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: PayslipInput) => {
      await api.post("/payslips", input);
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}

/** The payslip as the PDF the employee keeps. */
export function useDownloadPayslipPdf() {
  return useMutation({
    mutationFn: async (payslip: Payslip) => {
      const { data } = await api.get<Blob>(`/payslips/${payslip._id}/pdf`, {
        responseType: "blob",
      });
      saveBlob(data, payslipFileName(payslip));
    },
  });
}

/**
 * The whole payslip list, under the same search, as one Excel sheet from the
 * server: the sheet holds every row the list would page through.
 */
export function useDownloadPayslipsSheet() {
  return useMutation({
    mutationFn: async (search: string) => {
      const term = search.trim();
      const { data } = await api.get<Blob>("/payslips/export", {
        params: term ? { search: term } : undefined,
        responseType: "blob",
      });
      saveBlob(data, payslipsFileName());
    },
  });
}
