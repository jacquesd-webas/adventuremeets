import { useState } from "react";
import {
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  ListItemText,
  MenuItem,
  Select,
  Stack,
  Typography,
} from "@mui/material";
import AttendeeStatusEnum from "../../types/AttendeeStatusEnum";
import type {
  CustomRecipientFilters,
  RecipientOrigin,
} from "./customRecipientFilters";

type Props = {
  initialFilters: CustomRecipientFilters | null;
  onApply: (filters: CustomRecipientFilters) => void;
  onClose: () => void;
};

const statusOptions = Object.values(AttendeeStatusEnum).map((value) => ({
  value,
  label: value.charAt(0).toUpperCase() + value.slice(1),
}));

const originOptions: { value: RecipientOrigin; label: string }[] = [
  { value: "I", label: "Was invited" },
  { value: "S", label: "Signed up" },
  { value: "W", label: "Walk-in" },
  { value: "M", label: "Manual signup" },
];

export function CustomRecipientFilterDialog({
  initialFilters,
  onApply,
  onClose,
}: Props) {
  const [statuses, setStatuses] = useState<AttendeeStatusEnum[]>(
    initialFilters?.statuses ?? [],
  );
  const [origins, setOrigins] = useState<RecipientOrigin[]>(
    initialFilters?.origins ?? [],
  );

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Custom recipients</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2" color="text.secondary">
            Select one or more values in either field. Recipients must match
            both fields when both are selected.
          </Typography>
          <FormControl fullWidth>
            <InputLabel id="custom-recipient-status-label">Status</InputLabel>
            <Select
              labelId="custom-recipient-status-label"
              multiple
              value={statuses}
              label="Status"
              renderValue={(selected) =>
                selected
                  .map(
                    (status) =>
                      statusOptions.find((option) => option.value === status)
                        ?.label,
                  )
                  .join(", ")
              }
              onChange={(event) =>
                setStatuses(event.target.value as AttendeeStatusEnum[])
              }
            >
              {statusOptions.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  <Checkbox checked={statuses.includes(option.value)} />
                  <ListItemText primary={option.label} />
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl fullWidth>
            <InputLabel id="custom-recipient-origin-label">Origin</InputLabel>
            <Select
              labelId="custom-recipient-origin-label"
              multiple
              value={origins}
              label="Origin"
              renderValue={(selected) =>
                selected
                  .map(
                    (origin) =>
                      originOptions.find((option) => option.value === origin)
                        ?.label,
                  )
                  .join(", ")
              }
              onChange={(event) =>
                setOrigins(event.target.value as RecipientOrigin[])
              }
            >
              {originOptions.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  <Checkbox checked={origins.includes(option.value)} />
                  <ListItemText primary={option.label} />
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          onClick={() => onApply({ statuses, origins })}
          disabled={!statuses.length && !origins.length}
          variant="contained"
        >
          Apply
        </Button>
      </DialogActions>
    </Dialog>
  );
}
