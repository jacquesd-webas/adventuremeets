import {
  Alert,
  Button,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useState } from "react";
import { useCurrentOrganization } from "../../context/organizationContext";
import { useOrganizationPaymentSettings } from "../../hooks/useOrganizationPaymentSettings";

export function OrganizationPayments() {
  const { currentOrganizationId } = useCurrentOrganization();
  const { data, isLoading, error, saveSettings, isSaving, saveError } =
    useOrganizationPaymentSettings(currentOrganizationId);
  const [provider, setProvider] = useState<"stitch" | null>(null);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [baseUrl, setBaseUrl] = useState("https://express.stitch.money");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!data) return;
    setProvider(data.paymentProvider === "stitch" ? "stitch" : null);
    setClientId(data.paymentClientId);
    setBaseUrl(data.paymentBaseUrl);
  }, [data]);

  const save = async () => {
    await saveSettings({
      paymentProvider: provider,
      paymentClientId: clientId,
      paymentClientSecret: clientSecret || undefined,
      paymentBaseUrl: baseUrl,
      paymentWebhookSecret: webhookSecret || undefined,
    });
    setClientSecret("");
    setWebhookSecret("");
    setSaved(true);
  };

  return (
    <Stack sx={{ height: { xs: "auto", sm: "100%" }, minHeight: 0 }}>
      <Stack
        spacing={2}
        sx={{
          flex: { xs: "none", sm: 1 },
          minHeight: 0,
          overflowY: { xs: "visible", sm: "auto" },
          pr: { sm: 1 },
          pb: 1,
        }}
      >
        <Typography variant="h6">Payments</Typography>
        <Typography variant="body2" color="text.secondary">
          Configure the payment provider for this organisation.
        </Typography>
        {isLoading ? <Typography>Loading payment settings…</Typography> : null}
        {error ? (
          <Alert severity="error">Could not load payment settings.</Alert>
        ) : null}
        <TextField
          select
          label="Payment provider"
          value={provider ?? ""}
          onChange={(event) => {
            setProvider(event.target.value === "stitch" ? "stitch" : null);
            setSaved(false);
          }}
        >
          <MenuItem value="">None</MenuItem>
          <MenuItem value="stitch">Stitch</MenuItem>
          <MenuItem value="payfast" disabled>
            PayFast (coming later)
          </MenuItem>
        </TextField>
        {provider === "stitch" ? (
          <>
            <TextField
              label="Client ID"
              value={clientId}
              onChange={(event) => setClientId(event.target.value)}
            />
            <TextField
              label="Client secret"
              type="password"
              value={clientSecret}
              helperText={
                data?.hasClientSecret
                  ? "Leave blank to keep the saved secret"
                  : "Required"
              }
              onChange={(event) => setClientSecret(event.target.value)}
            />
            <TextField
              label="Base URL"
              value={baseUrl}
              onChange={(event) => setBaseUrl(event.target.value)}
            />
            <TextField
              label="Webhook signing secret"
              type="password"
              value={webhookSecret}
              helperText={
                data?.hasWebhookSecret
                  ? "Leave blank to keep the saved secret"
                  : "Enter the signing secret from Stitch to verify payment notifications"
              }
              onChange={(event) => setWebhookSecret(event.target.value)}
            />
          </>
        ) : null}
      </Stack>
      <Stack
        spacing={1}
        sx={{ flexShrink: 0, pt: 2, bgcolor: "background.paper" }}
      >
        <Button
          variant="contained"
          disabled={
            isSaving ||
            !data ||
            (provider === "stitch" &&
              (!clientId || (!data.hasClientSecret && !clientSecret)))
          }
          onClick={() => {
            void save().catch(() => undefined);
          }}
        >
          {isSaving ? "Saving…" : "Save payment settings"}
        </Button>
        {saved ? (
          <Alert severity="success">Payment settings saved.</Alert>
        ) : null}
        {saveError ? <Alert severity="error">{saveError.message}</Alert> : null}
      </Stack>
    </Stack>
  );
}
