export const templateQueryKeys = {
  list: (organizationId?: string) =>
    ["organization-templates", organizationId] as const,
  detail: (organizationId?: string, templateId?: string) =>
    ["organization-template", organizationId, templateId] as const,
};
