import {
  Box,
  Chip,
  Container,
  Dialog,
  DialogContent,
  Drawer,
  IconButton,
  Paper,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { MeetNotFound } from "../components/meet/MeetNotFound";
import { MeetStatusEnum } from "../types/MeetStatusEnum";
import { useFetchMeetSignup } from "../hooks/useFetchMeetSignup";
import { useAddAttendee } from "../hooks/useAddAttendee";
import { useCheckMeetAttendee } from "../hooks/useCheckMeetAttendee";
import { useApi } from "../hooks/useApi";
import { MeetSignupDuplicateDialog } from "../components/meet/MeetSignupDuplicateDialog";
import { MeetSignupSubmitted } from "../components/meet/MeetSignupSubmitted";
import { useMeetSignupSheetState } from "./MeetSignupSheetState";
import { getLocaleDefaults } from "../helpers/locale";
import {
  buildInternationalPhone,
  getDefaultPhoneCountry,
  isSupportedPhoneCountry,
  splitInternationalPhone,
} from "../components/formFields/InternationalPhoneField";
import { MeetInfoSummary } from "../components/meet/MeetInfoSummary";
import { PreviewBanner } from "../components/meet/PreviewBanner";
import { LoginForm } from "../components/auth/LoginForm";
import { MeetStatusAlert } from "../components/meet/MeetStatusAlert";
import { useAuth } from "../context/authContext";
import { useFetchUserMetaValues } from "../hooks/useFetchUserMetaValues";
import { useFetchPreviousMeetAnswers } from "../hooks/useFetchPreviousMeetAnswers";
import { useFetchOrganization } from "../hooks/useFetchOrganization";
import { useThemeMode } from "../context/ThemeModeContext";
import { getOrganizationBackground } from "../helpers/organizationTheme";
import { useFetchMeetAttendeeEdit } from "../hooks/useFetchMeetAttendeeEdit";
import { useQueryClient } from "@tanstack/react-query";
import {
  validateEmail,
  validatePhone,
  validateRequired,
} from "../helpers/validation";
import { MeetSignupFormFields } from "../components/meetSignup/MeetSignupFormFields";
import type { SignupAnswerSource } from "../components/meetSignup/MeetSignupAnswerSourceBadge";
import { getMeetSignupErrors } from "./meetSignupValidation";

const DEFAULT_OG_IMAGE = "/static/adventuremeets-logo.png";
const DEFAULT_OG_DESCRIPTION = "Join this meet on AdventureMeets.";

function toAbsoluteUrl(url?: string | null): string {
  const fallbackBase =
    typeof window !== "undefined" ? window.location.origin : "";
  const fallback = `${fallbackBase}${DEFAULT_OG_IMAGE}`;
  if (!url?.trim()) {
    return fallback;
  }
  try {
    return new URL(url, fallbackBase).toString();
  } catch {
    return fallback;
  }
}

function setMetaProperty(property: string, content: string): () => void {
  const selector = `meta[property="${property}"]`;
  const existing = document.head.querySelector<HTMLMetaElement>(selector);
  if (existing) {
    const previousContent = existing.getAttribute("content");
    existing.setAttribute("content", content);
    return () => {
      if (previousContent === null) {
        existing.removeAttribute("content");
      } else {
        existing.setAttribute("content", previousContent);
      }
    };
  }
  const created = document.createElement("meta");
  created.setAttribute("property", property);
  created.setAttribute("content", content);
  document.head.appendChild(created);
  return () => {
    created.remove();
  };
}

function parseBooleanQuery(value?: string | null): boolean | null {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  if (["true", "1", "yes", "y"].includes(normalized)) return true;
  if (["false", "0", "no", "n"].includes(normalized)) return false;
  return null;
}

function MeetSignupSheet() {
  const { code, attendeeId: attendeeIdParam } = useParams<{
    code: string;
    attendeeId?: string;
  }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const isPreview = searchParams.get("preview") === "true";
  const previewSource = searchParams.get("previewSource");
  const previewReturnTo = searchParams.get("returnTo");
  const guestOf = searchParams.get("guestOf");
  const checkinPin = searchParams.get("pin")?.trim() || "";
  const action = searchParams.get("action");
  const editAttendeeId = attendeeIdParam || searchParams.get("attendeeId");
  const isEditing =
    Boolean(editAttendeeId) &&
    (action === "edit" || searchParams.has("attendeeId"));
  const { data: meet, isLoading } = useFetchMeetSignup(code);
  const { attendee: editAttendee, refetch: refetchEditAttendee } =
    useFetchMeetAttendeeEdit(
      isEditing ? code : null,
      isEditing ? editAttendeeId : null,
    );
  const { data: privateOrganization } = useFetchOrganization(
    meet?.organizationId || undefined,
  );
  const { state, setField, setMetaValue, resetState } =
    useMeetSignupSheetState();
  const { addAttendeeAsync, isLoading: isSubmitting } = useAddAttendee();
  const { checkAttendeeAsync, isLoading: isCheckingAttendee } =
    useCheckMeetAttendee();
  const api = useApi();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const { mode } = useThemeMode();
  const { user, isAuthenticated, logout } = useAuth();
  const queryClient = useQueryClient();
  const mobilePreviewTopOffset = "var(--preview-banner-height, 0px)";
  const suppressAutofillRef = useRef(false);
  const metaAutofillRef = useRef<{
    userId: string;
    isMinor: boolean;
    values: Record<string, string | number | boolean>;
    sources: Record<string, SignupAnswerSource>;
  } | null>(null);
  const editPrefillRef = useRef(false);
  const queryPrefillRef = useRef(false);
  const [submitted, setSubmitted] = useState(false);
  const [submittedAttendeeId, setSubmittedAttendeeId] = useState<string | null>(
    null,
  );
  const [existingAttendee, setExistingAttendee] = useState<{
    id: string;
  } | null>(null);
  const [showDuplicateModal, setShowDuplicateModal] = useState(false);
  const [phoneCountry, setPhoneCountry] = useState(() => {
    const localeCountry = getLocaleDefaults().countryCode;
    return getDefaultPhoneCountry(localeCountry);
  });
  const [phoneLocal, setPhoneLocal] = useState("");
  const [lastCheckedContact, setLastCheckedContact] = useState<{
    email: string;
    phone: string;
  } | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [isProcessingSubmit, setIsProcessingSubmit] = useState(false);
  const {
    indemnityAccepted,
    fullName,
    email,
    org1Value,
    org2Value,
    wantsGuests,
    guests,
    metaValues,
    guardianName,
    isMinor,
  } = state;
  const disableIdentityFields = Boolean(isAuthenticated);
  const disablePhone = false;
  const disableGuests = Boolean(guestOf);
  const organizationFieldConfig = meet
    ? {
        customField1Name: meet.customField1Name ?? undefined,
        customField2Name: meet.customField2Name ?? undefined,
        customField1HelperText: meet.customField1HelperText ?? undefined,
        customField2HelperText: meet.customField2HelperText ?? undefined,
      }
    : null;

  const prefillUserId = isAuthenticated && !isEditing ? user?.id : undefined;
  const { data: userMetaValues, isLoading: userMetaLoading } =
    useFetchUserMetaValues(
      isMinor ? undefined : prefillUserId,
      meet?.organizationId,
    );
  const { data: previousAnswers, isLoading: previousAnswersLoading } =
    useFetchPreviousMeetAnswers(meet?.id, prefillUserId, isMinor);

  const loggedInName = user
    ? [user.firstName, user.lastName].filter(Boolean).join(" ") ||
      user.idp_profile?.name ||
      ""
    : "";

  // Automatically populate fields if user is logged in (minor name can be different though)
  useEffect(() => {
    if (!user || !isAuthenticated) return;
    if (suppressAutofillRef.current) return;
    if (loggedInName && !isMinor) {
      setField("fullName", loggedInName);
    }
    if (user.email) {
      setField("email", user.email);
    }
    if (user.phone) {
      const parsed = splitInternationalPhone(user.phone);
      setPhoneCountry(parsed.country);
      setPhoneLocal(parsed.local);
      setField("phone", buildInternationalPhone(parsed.country, parsed.local));
    }
  }, [
    isAuthenticated,
    user,
    setField,
    setPhoneCountry,
    setPhoneLocal,
    isMinor,
    loggedInName,
  ]);

  // Fill questions from the signed-in user's saved answers or earlier meets.
  useEffect(() => {
    if (isEditing) return;
    if (!prefillUserId || !meet || userMetaLoading || previousAnswersLoading)
      return;
    const previousPrefill = metaAutofillRef.current;
    if (
      previousPrefill?.userId === prefillUserId &&
      previousPrefill.isMinor === isMinor
    )
      return;
    const byKey = new Map<
      string,
      { value: string | number | boolean | null; source: SignupAnswerSource }
    >(
      Object.entries(previousAnswers).map(([key, value]) => [
        key,
        { value, source: "previous-meet" },
      ]),
    );
    if (!isMinor) {
      userMetaValues.forEach((item) => {
        if (item.value !== null && item.value !== "") {
          byKey.set(item.key, { value: item.value, source: "profile" });
        }
      });
    }
    const filledValues: Record<string, string | number | boolean> = {};
    const filledSources: Record<string, SignupAnswerSource> = {};
    (meet.metaDefinitions || []).forEach((field: any) => {
      if (field.fieldType === "static-text") return;
      const key = field.fieldKey;
      const existingValue = metaValues[key];
      const wasPrefilled =
        previousPrefill &&
        Object.prototype.hasOwnProperty.call(previousPrefill.values, key) &&
        existingValue === previousPrefill.values[key];
      if (field.fieldType === "checkbox" || field.fieldType === "switch") {
        if (wasPrefilled) setMetaValue(key, null);
        return;
      }
      if (
        existingValue !== undefined &&
        existingValue !== null &&
        existingValue !== "" &&
        !wasPrefilled
      ) {
        return;
      }
      const answer = byKey.get(key);
      const raw = answer?.value;
      if (!answer || raw === undefined || raw === null || raw === "") {
        if (wasPrefilled) setMetaValue(key, null);
        return;
      }
      if (field.fieldType === "number") {
        const parsed = Number(raw);
        if (!Number.isNaN(parsed)) {
          setMetaValue(key, parsed);
          filledValues[key] = parsed;
          filledSources[key] = answer.source;
        } else if (wasPrefilled) {
          setMetaValue(key, null);
        }
        return;
      }
      if (
        field.fieldType === "select" &&
        Array.isArray(field.config?.options) &&
        !field.config.options.includes(String(raw))
      ) {
        if (wasPrefilled) setMetaValue(key, null);
        return;
      }
      const value = String(raw);
      setMetaValue(key, value);
      filledValues[key] = value;
      filledSources[key] = answer.source;
    });
    metaAutofillRef.current = {
      userId: prefillUserId,
      isMinor,
      values: filledValues,
      sources: filledSources,
    };
  }, [
    isEditing,
    isMinor,
    meet,
    metaValues,
    prefillUserId,
    previousAnswers,
    previousAnswersLoading,
    setMetaValue,
    userMetaLoading,
    userMetaValues,
  ]);

  const metaValueSources: Record<string, SignupAnswerSource> = {};
  const currentPrefill = metaAutofillRef.current;
  if (currentPrefill) {
    Object.entries(currentPrefill.sources).forEach(([key, source]) => {
      if (metaValues[key] === currentPrefill.values[key]) {
        metaValueSources[key] = source;
      }
    });
  }

  const handleMetaValueChange = (
    key: string,
    value: string | number | boolean,
  ) => {
    if (metaAutofillRef.current) {
      delete metaAutofillRef.current.values[key];
      delete metaAutofillRef.current.sources[key];
    }
    setMetaValue(key, value);
  };

  // Suppress auto-filling when user logs out
  useEffect(() => {
    if (!isAuthenticated) {
      suppressAutofillRef.current = false;
      metaAutofillRef.current = null;
    }
  }, [isAuthenticated]);

  // Prefill identity from query params (used for guest links / minor sign-ups).
  useEffect(() => {
    if (queryPrefillRef.current) return;
    if (isEditing) return;

    const nameParam = searchParams.get("name")?.trim() || "";
    const isMinorParam = parseBooleanQuery(searchParams.get("isMinor"));

    if (nameParam) setField("fullName", nameParam);
    if (isMinorParam !== null) setField("isMinor", isMinorParam);

    // Only set the rest if not authenticated
    if (isAuthenticated) return;

    const emailParam = searchParams.get("email")?.trim() || "";
    const phoneCountryParam = searchParams.get("phoneCountry")?.trim() || "";
    const phoneLocalParam = searchParams.get("phoneLocal")?.trim() || "";

    if (emailParam) setField("email", emailParam);

    // Only prefill phone is it all checks out
    if (
      phoneCountryParam &&
      phoneLocalParam &&
      isSupportedPhoneCountry(phoneCountryParam)
    ) {
      setPhoneCountry(phoneCountryParam.toUpperCase());
      setPhoneLocal(phoneLocalParam.trim());
      setField(
        "phone",
        buildInternationalPhone(
          phoneCountryParam.toUpperCase(),
          phoneLocalParam,
        ).trim(),
      );
    }

    queryPrefillRef.current = true;
  }, [
    isAuthenticated,
    isEditing,
    phoneCountry,
    phoneLocal,
    searchParams,
    setField,
    setPhoneCountry,
    setPhoneLocal,
  ]);

  // Edit mode - pre-fill form with existing attendee data
  useEffect(() => {
    if (!editAttendee || editPrefillRef.current) return;
    if (!meet) return;
    editPrefillRef.current = true;
    suppressAutofillRef.current = true;
    metaAutofillRef.current = null;
    setExistingAttendee({ id: editAttendee.id });
    setLastCheckedContact({
      email: editAttendee.email ?? "",
      phone: editAttendee.phone ?? "",
    });
    if (editAttendee.name) {
      setField("fullName", editAttendee.name);
    }
    if (editAttendee.email) {
      setField("email", editAttendee.email);
    }
    if (editAttendee.phone) {
      const parsed = splitInternationalPhone(editAttendee.phone);
      setPhoneCountry(parsed.country);
      setPhoneLocal(parsed.local);
      setField("phone", buildInternationalPhone(parsed.country, parsed.local));
    }
    if (editAttendee.org1Value) {
      setField("org1Value", editAttendee.org1Value);
    }
    if (editAttendee.org2Value) {
      setField("org2Value", editAttendee.org2Value);
    }
    const guestsCount = Number(editAttendee.guests || 0);
    setField("wantsGuests", guestsCount > 0);
    setField(
      "guests",
      Array.from(
        { length: Math.max(0, guestsCount) },
        (_, index) =>
          editAttendee.guestsList?.[index] ?? { name: "", isMinor: false },
      ),
    );
    if (editAttendee.indemnityAccepted !== undefined) {
      setField("indemnityAccepted", Boolean(editAttendee.indemnityAccepted));
    }
    if (editAttendee.isMinor !== undefined && editAttendee.isMinor !== null) {
      setField("isMinor", Boolean(editAttendee.isMinor));
    }
    if (editAttendee.guardianName) {
      setField("guardianName", editAttendee.guardianName);
    }
    const valuesByKey = new Map(
      (editAttendee.metaValues || []).map((item) => [
        item.fieldKey,
        item.value,
      ]),
    );
    (meet.metaDefinitions || []).forEach((field: any) => {
      if (field.fieldType === "static-text") return;
      const raw = valuesByKey.get(field.fieldKey);
      if (raw === undefined || raw === null) return;
      if (field.fieldType === "checkbox" || field.fieldType === "switch") {
        setMetaValue(field.fieldKey, raw === "true");
        return;
      }
      if (field.fieldType === "number") {
        const parsed = Number(raw);
        if (!Number.isNaN(parsed)) {
          setMetaValue(field.fieldKey, parsed);
        }
        return;
      }
      setMetaValue(field.fieldKey, raw);
    });
  }, [
    editAttendee,
    meet,
    setField,
    setMetaValue,
    setPhoneCountry,
    setPhoneLocal,
  ]);

  // Prevent background scrolling when modal is open
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  // Set organization-specific background and theme, and clean up on unmount
  useEffect(() => {
    const previousBackgroundColor = document.body.style.backgroundColor;
    const previousBackgroundImage = document.body.style.backgroundImage;
    const previousOrgTheme = document.body.getAttribute("data-org-theme");
    const previousThemeBase = document.body.getAttribute("data-theme-base");

    const resolvedBase =
      mode === "glass"
        ? window.localStorage.getItem("themeBaseMode") || "light"
        : mode;
    const { image, color } = getOrganizationBackground(
      mode,
      privateOrganization?.theme,
    );
    document.body.style.backgroundColor = color;
    document.body.style.backgroundImage = `url("${image}")`;
    document.body.setAttribute("data-theme-base", resolvedBase);

    if (privateOrganization?.theme) {
      document.body.setAttribute("data-org-theme", privateOrganization.theme);
    } else {
      document.body.removeAttribute("data-org-theme");
    }

    return () => {
      document.body.style.backgroundColor = previousBackgroundColor;
      document.body.style.backgroundImage = previousBackgroundImage;
      if (previousOrgTheme) {
        document.body.setAttribute("data-org-theme", previousOrgTheme);
      } else {
        document.body.removeAttribute("data-org-theme");
      }
      if (previousThemeBase) {
        document.body.setAttribute("data-theme-base", previousThemeBase);
      } else {
        document.body.removeAttribute("data-theme-base");
      }
    };
  }, [mode, privateOrganization?.theme]);

  // Switch name and guardian fields if the user is a minor and user is logged in
  useEffect(() => {
    if (disableIdentityFields && isMinor) {
      if (loggedInName && loggedInName !== guardianName) {
        setField("guardianName", loggedInName);
        setField("fullName", "");
        setNameError("");
      }
    }
  }, [
    isMinor,
    disableIdentityFields,
    loggedInName,
    setField,
    setNameError,
    guardianName,
    fullName,
  ]);

  useEffect(() => {
    const title = meet?.name?.trim() || "AdventureMeets";
    const description = meet?.description?.trim() || DEFAULT_OG_DESCRIPTION;
    const image = toAbsoluteUrl(meet?.imageUrl);
    const url = window.location.href;

    const previousTitle = document.title;
    document.title = title;

    const restoreTitle = setMetaProperty("og:title", title);
    const restoreDescription = setMetaProperty("og:description", description);
    const restoreImage = setMetaProperty("og:image", image);
    const restoreUrl = setMetaProperty("og:url", url);

    return () => {
      document.title = previousTitle;
      restoreUrl();
      restoreImage();
      restoreDescription();
      restoreTitle();
    };
  }, [meet?.description, meet?.imageUrl, meet?.name]);

  const handleLogout = () => {
    suppressAutofillRef.current = true;
    resetState();
    const localeCountry = getLocaleDefaults().countryCode;
    setPhoneCountry(getDefaultPhoneCountry(localeCountry));
    setPhoneLocal("");
    setField("fullName", "");
    setField("email", "");
    setField("phone", "");
    setField("org1Value", "");
    setField("org2Value", "");
    setLastCheckedContact(null);
    setExistingAttendee(null);
    setShowDuplicateModal(false);
    setSubmitted(false);
    setSubmittedAttendeeId(null);
    setSubmitAttempted(false);
  };

  const handleCloseSheet = () => {
    if (isPreview && window.opener) {
      window.close();
      return;
    }
    if (isPreview && previewReturnTo) {
      navigate(previewReturnTo, { replace: true });
      return;
    }
    if (location.key !== "default") {
      navigate(-1);
      return;
    }
    navigate("/", { replace: true });
  };

  const handleSignOut = () => {
    handleLogout();
    logout();
  };

  const isOpenMeet = meet?.statusId === MeetStatusEnum.Open;
  const isDraftMeet = meet?.statusId === MeetStatusEnum.Draft;
  const hasValidCheckinPin = Boolean(
    checkinPin && meet?.checkinPin && checkinPin === meet.checkinPin,
  );
  const canSubmitSignup = isOpenMeet || hasValidCheckinPin;
  const showEmailField = meet?.requireEmail !== false;
  const showPhoneField = meet?.requirePhone !== false;
  const closeButtonLabel = isPreview
    ? previewSource === "editor"
      ? "Back to editing"
      : "Close preview"
    : "Close";

  if (!isLoading && !meet) {
    return <MeetNotFound />;
  }

  if (!isLoading && isDraftMeet && !isPreview) {
    return <MeetNotFound />;
  }

  if (submitted) {
    return (
      <Box
        sx={{
          height: "100vh",
          "@supports (height: 100dvh)": { height: "100dvh" },
          position: "relative",
          overflowY: "auto",
          WebkitOverflowScrolling: "touch",
        }}
      >
        {isPreview ? (
          <Box
            sx={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              zIndex: 2,
              bgcolor: "warning.light",
              px: 2,
              py: 1.5,
              boxShadow: 1,
            }}
          >
            <Typography
              variant="body2"
              align="center"
              color="text.primary"
              fontWeight={600}
            >
              PREVIEW ONLY - No changes were saved on this form
            </Typography>
          </Box>
        ) : null}
        <Box
          sx={{ pt: isPreview ? (isMobile ? mobilePreviewTopOffset : 10) : 0 }}
        >
          <MeetSignupSubmitted
            firstName={fullName.trim().split(/\s+/)[0] || ""}
            lastName={fullName.trim().split(/\s+/).slice(1).join(" ") || ""}
            email={email}
            phoneCountry={phoneCountry}
            phoneLocal={phoneLocal}
            organizationId={meet?.organizationId}
            meetId={meet?.id}
            attendeeId={submittedAttendeeId || undefined}
            shareCode={code}
            hasIndemnity={Boolean(meet?.hasIndemnity)}
            hasPdfIndemnityTemplate={Boolean(meet?.hasPdfIndemnityTemplate)}
            namedGuests={Boolean(meet?.namedGuests)}
            guests={guests}
            isMinor={isMinor}
            isOrganizationPrivate={privateOrganization?.isPrivate}
            isPreview={isPreview}
            isGuest={Boolean(guestOf)}
            isRsvpMode={Boolean(meet?.autoPlacement)}
          />
        </Box>
      </Box>
    );
  }

  const validationErrors =
    submitAttempted && meet ? getMeetSignupErrors(meet, state, phoneLocal) : {};

  const handleNameBlur = () => {
    setNameError(validateRequired(fullName, "Name"));
  };

  const handleEmailBlur = () => {
    if (!showEmailField) {
      setEmailError(null);
      return;
    }
    const formatError = validateEmail(email);
    setEmailError(formatError);
    if (!formatError && !isMinor) {
      checkForDuplicate();
    }
  };

  const handlePhoneBlur = () => {
    if (!showPhoneField) {
      setPhoneError(null);
      return;
    }
    const error = validatePhone(phoneLocal);
    setPhoneError(error);
    if (!error && !isMinor) {
      checkForDuplicate();
    }
  };

  const checkForDuplicate = async () => {
    if (!meet) return;
    if (isEditing) return;
    if (isMinor) return;
    const trimmedEmail = showEmailField && !isMinor ? email.trim() : "";
    const trimmedPhone = showPhoneField
      ? buildInternationalPhone(phoneCountry, phoneLocal)
      : "";
    if (!trimmedEmail && !trimmedPhone) return;
    if (
      lastCheckedContact &&
      lastCheckedContact.email === trimmedEmail &&
      lastCheckedContact.phone === trimmedPhone
    ) {
      return;
    }
    const check = await checkAttendeeAsync({
      meetId: meet.id,
      email: trimmedEmail,
      phone: trimmedPhone,
    });
    setLastCheckedContact({ email: trimmedEmail, phone: trimmedPhone });
    if (check.attendee) {
      setExistingAttendee({ id: check.attendee.id });
      setShowDuplicateModal(true);
    }
  };

  const buildMetaPayload = () =>
    (meet?.metaDefinitions || [])
      .filter((field) => field.fieldType !== "static-text")
      .map((field) => {
        const key = field.fieldKey;
        const value = metaValues[key];
        if (value === undefined || value === null || value === "") {
          return null;
        }
        return { definitionId: field.id, value: String(value) };
      })
      .filter((value): value is { definitionId: string; value: string } =>
        Boolean(value),
      );

  const handleSubmit = async () => {
    if (!meet || isProcessingSubmit || isSubmitting || isCheckingAttendee)
      return;
    const errors = getMeetSignupErrors(meet, state, phoneLocal);
    setSubmitAttempted(true);
    if (Object.keys(errors).length) {
      requestAnimationFrame(() => {
        const firstError = document.querySelector<HTMLElement>(
          '[data-signup-error="true"]',
        );
        firstError?.scrollIntoView?.({ behavior: "smooth", block: "center" });
        const control =
          firstError?.querySelector<HTMLElement>("[aria-invalid='true']") ??
          firstError?.querySelector<HTMLElement>("input[type='checkbox']");
        control?.focus({ preventScroll: true });
      });
      return;
    }
    if (isPreview) {
      setSubmitted(true);
      return;
    }
    setIsProcessingSubmit(true);
    try {
      if (isEditing && existingAttendee) {
        await handleUpdate();
        return;
      }
      const fullPhone = buildInternationalPhone(phoneCountry, phoneLocal);
      if (!isEditing && !isMinor) {
        const trimmedEmail = email.trim();
        const check = await checkAttendeeAsync({
          meetId: meet.id,
          email: trimmedEmail || undefined,
          phone: fullPhone,
        });
        if (check.attendee) {
          setExistingAttendee({ id: check.attendee.id });
          setShowDuplicateModal(true);
          return;
        }
      }
      const metaPayload = buildMetaPayload();
      const submittedEmail = showEmailField ? email : "";
      const submittedPhone = showPhoneField
        ? buildInternationalPhone(phoneCountry, phoneLocal)
        : "";
      const res = await addAttendeeAsync({
        meetId: meet.id,
        userId: isAuthenticated ? user?.id : undefined,
        name: fullName,
        email: submittedEmail,
        phone: submittedPhone,
        org1Value: org1Value || undefined,
        org2Value: org2Value || undefined,
        guestOf: guestOf || undefined,
        isMinor: isMinor,
        GuardianName: isMinor ? guardianName || undefined : undefined,
        guests: wantsGuests ? guests.length : 0,
        guestsList: wantsGuests && meet.namedGuests ? guests : [],
        indemnityAccepted: meet.hasPdfIndemnityTemplate
          ? false
          : indemnityAccepted,
        indemnityMinors: "",
        metaValues: metaPayload,
        checkinPin: checkinPin || undefined,
      });
      setSubmittedAttendeeId(res?.attendee?.id ?? null);
      setSubmitted(true);
    } finally {
      setIsProcessingSubmit(false);
    }
  };

  const handleUpdate = async () => {
    if (!meet || !existingAttendee) return;
    const fullPhone = showPhoneField
      ? buildInternationalPhone(phoneCountry, phoneLocal)
      : "";
    const metaPayload = buildMetaPayload();
    const payload = {
      name: fullName,
      email: showEmailField ? email : "",
      phone: fullPhone,
      org1Value: org1Value || undefined,
      org2Value: org2Value || undefined,
      isMinor: isMinor,
      GuardianName: isMinor ? guardianName || undefined : undefined,
      guests: wantsGuests ? guests.length : 0,
      guestsList: wantsGuests && meet.namedGuests ? guests : [],
      indemnityAccepted: meet.hasPdfIndemnityTemplate
        ? false
        : indemnityAccepted,
      indemnityMinors: "",
      metaValues: metaPayload,
    };
    if (editAttendeeId && code) {
      // TODO: move this to hook
      await api.patch(`/meets/${code}/attendee/${existingAttendee.id}`, {
        ...payload,
      });
      await queryClient.invalidateQueries({
        queryKey: ["attendee-edit", editAttendeeId],
      });
    } else {
      await api.patch(
        `/meets/${meet.id}/attendees/${existingAttendee.id}`,
        payload,
      );
    }
    if (editAttendeeId) {
      refetchEditAttendee();
    }
    setSubmittedAttendeeId(existingAttendee.id);
    setShowDuplicateModal(false);
    setSubmitted(true);
  };

  const handleCancelEdit = () => {
    if (!code || !editAttendeeId) return;
    window.location.href = `/meets/${code}/${editAttendeeId}`;
  };

  const handleRemove = async () => {
    if (!meet || !existingAttendee) return;
    await api.del(`/meets/${meet.id}/attendees/${existingAttendee.id}`);
    setSubmittedAttendeeId(null);
    setShowDuplicateModal(false);
    setSubmitted(true);
  };

  return (
    <Box
      sx={{
        height: "100vh",
        "@supports (height: 100dvh)": { height: "100dvh" },
        position: "relative",
      }}
    >
      {isPreview ? <PreviewBanner /> : null}
      <Container
        maxWidth={isMobile ? false : "md"}
        disableGutters={isMobile}
        sx={{
          py: isMobile ? 0 : 6,
          pb: isMobile ? "calc(24px + env(safe-area-inset-bottom))" : 6,
          pt: isPreview
            ? isMobile
              ? mobilePreviewTopOffset
              : 6
            : isMobile
              ? 0
              : 6,
          minHeight: "100%",
          height: "100%",
          overflowY: "auto",
          WebkitOverflowScrolling: "touch",
        }}
      >
        <Paper
          variant="outlined"
          sx={{
            p: isMobile ? 2 : 3,
            minHeight: "100%",
            borderRadius: isMobile ? 0 : 2,
            boxShadow: isMobile ? "none" : undefined,
          }}
        >
          {isLoading || !meet ? (
            <Typography color="text.secondary">Loading meet...</Typography>
          ) : (
            <Stack spacing={1.5}>
              <MeetInfoSummary
                meet={meet}
                isPreview={isPreview}
                actionSlot={
                  <Stack direction="row" spacing={1} alignItems="center">
                    {guestOf ? (
                      <Chip label="Guest" size="small" color="info" />
                    ) : null}
                    <Tooltip title={closeButtonLabel}>
                      <IconButton
                        onClick={handleCloseSheet}
                        size="small"
                        aria-label={closeButtonLabel}
                        data-testid="close-meet-signup-sheet"
                      >
                        <CloseIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Stack>
                }
              />
              {!isPreview && meet && !hasValidCheckinPin && (
                <MeetStatusAlert
                  statusId={meet.statusId}
                  openingDate={meet.openingDate}
                  isRsvpMode={Boolean(meet.autoPlacement)}
                />
              )}
              {(canSubmitSignup || isPreview) && (
                <MeetSignupFormFields
                  meet={meet}
                  fullName={fullName}
                  email={email}
                  organization={organizationFieldConfig}
                  phoneCountry={phoneCountry}
                  phoneLocal={phoneLocal}
                  nameError={
                    submitAttempted
                      ? (validationErrors.fullName ?? null)
                      : nameError
                  }
                  emailError={
                    submitAttempted
                      ? (validationErrors.email ?? null)
                      : emailError
                  }
                  phoneError={
                    submitAttempted
                      ? (validationErrors.phone ?? null)
                      : phoneError
                  }
                  disableIdentityFields={disableIdentityFields}
                  disablePhone={disablePhone}
                  disableGuests={disableGuests}
                  guardianName={guardianName}
                  org1Value={org1Value}
                  org2Value={org2Value}
                  wantsGuests={wantsGuests}
                  guests={guests}
                  metaValues={metaValues}
                  metaValueSources={metaValueSources}
                  indemnityAccepted={indemnityAccepted}
                  errors={validationErrors}
                  isMinor={isMinor}
                  isSubmitDisabled={
                    isProcessingSubmit || isSubmitting || isCheckingAttendee
                  }
                  isSubmitting={isSubmitting}
                  isEditing={isEditing}
                  isAuthenticated={isAuthenticated}
                  onSubmit={handleSubmit}
                  onCancelEdit={handleCancelEdit}
                  onSignInClick={() => setLoginOpen(true)}
                  onSignOutClick={handleSignOut}
                  onCheckDuplicate={
                    isEditing ? () => undefined : checkForDuplicate
                  }
                  onNameBlur={handleNameBlur}
                  onEmailBlur={handleEmailBlur}
                  onPhoneBlur={handlePhoneBlur}
                  setField={setField}
                  setMetaValue={handleMetaValueChange}
                  setPhoneCountry={setPhoneCountry}
                  setPhoneLocal={setPhoneLocal}
                />
              )}
            </Stack>
          )}
        </Paper>
        <MeetSignupDuplicateDialog
          open={showDuplicateModal}
          onClose={() => setShowDuplicateModal(false)}
          onRemove={handleRemove}
          onUpdate={handleUpdate}
          isRsvpMode={Boolean(meet?.autoPlacement)}
        />
        {isMobile ? (
          <Drawer
            anchor="bottom"
            open={loginOpen}
            onClose={() => setLoginOpen(false)}
            slotProps={{
              backdrop: {
                sx: { backgroundColor: "rgba(0,0,0,0.35)" },
              },
            }}
            ModalProps={{
              keepMounted: true,
              disableAutoFocus: true,
              disableEnforceFocus: true,
              disableRestoreFocus: true,
            }}
            PaperProps={{
              sx: {
                borderTopLeftRadius: 20,
                borderTopRightRadius: 20,
                maxHeight: "78vh",
                overflowY: "auto",
                pb: "calc(16px + env(safe-area-inset-bottom))",
              },
            }}
          >
            <Box sx={{ px: 2, pt: 2, pb: 2.5 }}>
              <Typography variant="h6" sx={{ mb: 2 }}>
                Login
              </Typography>
              <LoginForm
                onSuccess={() => setLoginOpen(false)}
                submitLabel="Login"
                showSocialButtons
              />
            </Box>
          </Drawer>
        ) : (
          <Dialog
            open={loginOpen}
            onClose={() => setLoginOpen(false)}
            fullWidth
            maxWidth="sm"
          >
            <DialogContent sx={{ pt: 2 }}>
              <LoginForm
                onSuccess={() => setLoginOpen(false)}
                submitLabel="Login"
                showSocialButtons
              />
            </DialogContent>
          </Dialog>
        )}
      </Container>
    </Box>
  );
}

export default MeetSignupSheet;
