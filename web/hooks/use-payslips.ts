import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useInfiniteList } from "@/hooks/use-infinite-list";
import { api } from "@/lib/api";
import type { Employee, Payslip } from "@/types";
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
  allowances: number;
  deductions: number;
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
