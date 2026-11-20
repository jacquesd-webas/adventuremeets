import { Chip, Tooltip } from "@mui/material";

const origins = {
  I: { label: "Was invited", color: "info" },
  S: { label: "Signed up", color: "success" },
  W: { label: "Walk-in", color: "warning" },
  M: { label: "Manually added", color: "error" },
} as const;

export function OriginTag({ origin }: { origin: string }) {
  if (!origin) return null;
  const details = origins[origin as keyof typeof origins];
  return (
    <Tooltip title={details?.label ?? origin}>
      <Chip
        label={origin}
        color={details?.color ?? "default"}
        size="small"
        sx={{
          width: "2em",
          height: "2em",
          borderRadius: "0.3em",
          fontSize: "inherit",
          ...(origin === "W" ? { bgcolor: "#fdd835", color: "#1f2937" } : {}),
          "& .MuiChip-label": { px: 0, fontSize: "inherit" },
        }}
      />
    </Tooltip>
  );
}
