import { Alert } from "@mui/material";
import { useState } from "react";

type Props = {
  message?: string;
};

export function MaintenanceBanner({ message }: Props) {
  const [dismissedMessage, setDismissedMessage] = useState<string | null>(null);

  if (!message || dismissedMessage === message) return null;

  return (
    <Alert
      severity="warning"
      closeText="Dismiss maintenance notice"
      onClose={() => setDismissedMessage(message)}
      sx={{ flexShrink: 0, borderRadius: 0, overflowWrap: "anywhere" }}
    >
      {message}
    </Alert>
  );
}
