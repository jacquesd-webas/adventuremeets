import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./useApi";
import { Template } from "../types/TemplateModel";
import { templateQueryKeys } from "./templateQueryKeys";

type CreateTemplatePayload = {
  organizationId: string;
  ownerScope?: "organization" | "personal";
  name: string;
  description?: string;
  approvedResponse?: string;
  rejectResponse?: string;
  waitlistResponse?: string;
  indemnity?: string;
  metaDefinitions?: Array<{
    id?: string;
    fieldKey: string;
    label: string;
    fieldType: string;
    required?: boolean;
    config?: Record<string, any>;
  }>;
};

export function useCreateTemplate() {
  const api = useApi();
  const queryClient = useQueryClient();

  const mutation = useMutation<Template, Error, CreateTemplatePayload>({
    mutationFn: async ({
      organizationId,
      ownerScope,
      name,
      description,
      approvedResponse,
      rejectResponse,
      waitlistResponse,
      indemnity,
      metaDefinitions,
    }) => {
      const res = await api.post<{ template: Template }>(
        `/organizations/${organizationId}/templates`,
        {
          name,
          ownerScope,
          description,
          approvedResponse,
          rejectResponse,
          waitlistResponse,
          indemnity,
          metaDefinitions,
        },
      );
      return res.template;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: templateQueryKeys.list(variables.organizationId),
      });
    },
  });

  return {
    createTemplate: mutation.mutate,
    createTemplateAsync: mutation.mutateAsync,
    isLoading: mutation.isPending,
    error: mutation.error ? mutation.error.message : null,
  };
}
