import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./useApi";
import { organizationQueryKeys } from "./organizationQueryKeys";

export type OrganizationPaymentSettings = {
  paymentProvider: "stitch" | "payfast" | null;
  paymentClientId: string;
  paymentBaseUrl: string;
  hasClientSecret: boolean;
  hasWebhookSecret: boolean;
};

export type UpdatePaymentSettings = {
  paymentProvider: "stitch" | "payfast" | null;
  paymentClientId: string;
  paymentClientSecret?: string;
  paymentBaseUrl: string;
  paymentWebhookSecret?: string;
};

export function useOrganizationPaymentSettings(organizationId?: string | null) {
  const api = useApi();
  const queryClient = useQueryClient();
  const queryKey = organizationQueryKeys.paymentSettings(
    organizationId ?? undefined,
  );

  const query = useQuery({
    queryKey,
    enabled: Boolean(organizationId),
    queryFn: () =>
      api.get<OrganizationPaymentSettings>(
        `/organizations/${organizationId}/payment-settings`,
      ),
  });
  const mutation = useMutation({
    mutationFn: (settings: UpdatePaymentSettings) =>
      api.patch<OrganizationPaymentSettings>(
        `/organizations/${organizationId}/payment-settings`,
        settings,
      ),
    onSuccess: (settings) => {
      queryClient.setQueryData(queryKey, settings);
      queryClient.invalidateQueries({
        queryKey: organizationQueryKeys.detail(organizationId ?? undefined),
      });
    },
  });
  return {
    ...query,
    saveSettings: mutation.mutateAsync,
    isSaving: mutation.isPending,
    saveError: mutation.error,
  };
}
