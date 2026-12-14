import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useInfiniteList } from "@/hooks/use-infinite-list";
import { api } from "@/lib/api";
import type {
  DirectoryEntry,
  Employee,
  EmploymentStatus,
  InviteStatus,
  Role,
} from "@/types";
import { invalidateAppData } from "@/lib/invalidate";

export const EMPLOYEES_KEY = ["employees"] as const;

export interface EmployeePayload {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  position: string;
  department?: string;
  basicSalary?: number;
  allowances?: number;
  deductions?: number;
  joinDate: string;
  password?: string;
  role?: Role;
  bio: string;
  canCheckInAnywhere?: boolean;
  managerId?: string | null;
}

export type EmployeeUpdatePayload = Partial<EmployeePayload> & {
  employmentStatus?: EmploymentStatus;
};

export interface CreateEmployeeResult {
  success: boolean;
  employee: Employee;
  invite: InviteStatus;
}

export interface EmployeeListFilters {
  department: string;
  search: string;
}

export function employeeListParams({ department, search }: EmployeeListFilters) {
  const term = search.trim();

  return {
    ...(department ? { department } : {}),
    ...(term ? { search: term } : {}),
  };
}

export function useEmployeeList(filters: EmployeeListFilters) {
  return useInfiniteList<Employee>({
    queryKey: EMPLOYEES_KEY,
    path: "/employees",
    params: employeeListParams(filters),
  });
}

export function useEmployeeDirectory(enabled = true) {
  return useQuery({
    queryKey: [...EMPLOYEES_KEY, "directory"],
    queryFn: async () => {
      const { data } = await api.get<{ data: DirectoryEntry[] }>(
        "/employees/directory",
      );
      return data.data;
    },
    enabled,
  });
}

export function useCreateEmployee() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: EmployeePayload) => {
      const { data } = await api.post<CreateEmployeeResult>(
        "/employees",
        input,
      );
      return data;
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}

export function useUpdateEmployee() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      input,
    }: {
      id: string;
      input: EmployeeUpdatePayload;
    }) => {
      const { data } = await api.put(`/employees/${id}`, input);
      return data;
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}

export function useResendInvite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await api.post<{
        success: boolean;
        invite: InviteStatus;
      }>(`/employees/${id}/invite`);
      return data;
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}

export function useDeleteEmployee() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/employees/${id}`);
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}
