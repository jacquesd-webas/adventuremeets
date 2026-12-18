import { ReactNode } from "react";
import { Box, Card, CardActionArea, Typography } from "@mui/material";

type MeetShareOptionProps = {
  label: string;
  icon: ReactNode;
  onClick?: () => void;
  href?: string;
  target?: string;
  rel?: string;
  selected?: boolean;
  disabled?: boolean;
};

export function MeetShareOption({
  label,
  icon,
  onClick,
  href,
  target,
  rel,
  selected,
  disabled,
}: MeetShareOptionProps) {
  return (
    <Card
      variant="outlined"
      sx={{
        borderColor: selected ? "primary.main" : "divider",
        bgcolor: disabled ? "action.disabledBackground" : undefined,
      }}
    >
      <CardActionArea
        href={href}
        target={target}
        rel={rel}
        onClick={onClick}
        aria-pressed={selected}
        disabled={disabled}
        sx={{
          minHeight: 108,
          px: 1,
          py: 2,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 1,
        }}
      >
        <Box
          sx={{
            color: disabled ? "text.disabled" : "primary.main",
            display: "flex",
          }}
        >
          {icon}
        </Box>
        <Typography
          variant="body2"
          fontWeight={600}
          textAlign="center"
          color={disabled ? "text.disabled" : "text.primary"}
        >
          {label}
        </Typography>
      </CardActionArea>
    </Card>
  );
}
