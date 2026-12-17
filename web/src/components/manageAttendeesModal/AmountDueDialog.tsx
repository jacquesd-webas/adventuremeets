import {
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useState } from "react";

type AmountDueDialogProps = {
  open: boolean;
  defaultCents: number;
  currencySymbol?: string;
  onClose: () => void;
  onConfirm: (amountDueCents: number, doNotPromptAgain: boolean) => void;
};

export function AmountDueDialog({
  open,
  defaultCents,
  currencySymbol,
  onClose,
  onConfirm,
}: AmountDueDialogProps) {
  const [amount, setAmount] = useState("");
  const [doNotPromptAgain, setDoNotPromptAgain] = useState(false);
  useEffect(() => {
    if (open) {
      setAmount((defaultCents / 100).toFixed(2));
      setDoNotPromptAgain(false);
    }
  }, [open, defaultCents]);
  const parsed = Number(amount);
  const cents = Math.round(parsed * 100);
  const valid =
    amount.trim() !== "" &&
    Number.isFinite(parsed) &&
    parsed >= 0 &&
    Number.isSafeInteger(cents) &&
    Math.abs(parsed * 100 - cents) < 0.000001;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      sx={{ zIndex: (theme) => theme.zIndex.modal + 2 }}
    >
      <DialogTitle>Confirm amount due</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ mb: 2 }}>
          Please confirm the amount the attendee should pay in full (including
          any guests, wildcard discounts and children).
        </Typography>
        <TextField
          autoFocus
          fullWidth
          label={
            currencySymbol ? `Amount due (${currencySymbol})` : "Amount due"
          }
          type="number"
          inputProps={{ min: 0, step: "0.01" }}
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
        <FormControlLabel
          control={
            <Checkbox
              checked={doNotPromptAgain}
              onChange={(event) => setDoNotPromptAgain(event.target.checked)}
            />
          }
          label="Do not prompt again"
        />
        {doNotPromptAgain ? (
          <Typography variant="caption" color="text.secondary" display="block">
            Future acceptances for this meet will use the meet cost during this
            browser session. Costs can be edited later if necessary.
          </Typography>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          disabled={!valid}
          onClick={() => onConfirm(cents, doNotPromptAgain)}
        >
          Accept attendee
        </Button>
      </DialogActions>
    </Dialog>
  );
}
