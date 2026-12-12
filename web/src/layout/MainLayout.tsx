import {
  AppBar,
  Avatar,
  Box,
  Container,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import DarkModeIcon from "@mui/icons-material/DarkMode";
import LightModeIcon from "@mui/icons-material/LightMode";
import ViewDayOutlinedIcon from "@mui/icons-material/ViewDayOutlined";
import MenuIcon from "@mui/icons-material/Menu";
import LogoutIcon from "@mui/icons-material/Logout";
import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import ApartmentOutlinedIcon from "@mui/icons-material/ApartmentOutlined";
import PrivacyTipOutlinedIcon from "@mui/icons-material/PrivacyTipOutlined";
import GavelOutlinedIcon from "@mui/icons-material/GavelOutlined";
import CloseIcon from "@mui/icons-material/Close";
import { useMemo, useState, MouseEvent, useEffect, ReactNode } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import {
  ProfileContent,
  ProfileModal,
} from "../components/profile/ProfileModal";
import {
  OrganizationContent,
  OrganizationModal,
} from "../components/profile/OrganizationModal";
import { getLogoSrc } from "../helpers/logo";
import { UploadMeetDialog } from "../components/admin/UploadMeetDialog";
import { useThemeMode } from "../context/ThemeModeContext";
import { useAuth } from "../context/authContext";
import { useCurrentOrganization } from "../context/organizationContext";
import { useFetchOrganization } from "../hooks/useFetchOrganization";
import { ChooseOrganizationModal } from "../components/auth/ChooseOrganizationModal";
import { OrganizationSwitcherButton } from "./OrganizationSwitcherButton";
import { PendingInvitePromptModal } from "../components/auth/PendingInvitePromptModal";
import { MaintenanceBanner } from "./MaintenanceBanner";
import {
  getAllowedThemeModes,
  getOrganizationBackground,
} from "../helpers/organizationTheme";

const navItems = [
  { label: "Dashboard", path: "/" },
  { label: "Calendar", path: "/calendar" },
  { label: "List", path: "/plan" },
];

export type MainLayoutOutletContext = {
  setMobileHeaderAction: (action: ReactNode | null) => void;
};

function MainLayout() {
  const nav = useNavigate();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down(820));
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [adminAnchorEl, setAdminAnchorEl] = useState<null | HTMLElement>(null);
  const [orgModalOpen, setOrgModalOpen] = useState(false);
  const [uploadMeetOpen, setUploadMeetOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileAdminOpen, setMobileAdminOpen] = useState(false);
  const [mobileHeaderAction, setMobileHeaderAction] =
    useState<ReactNode | null>(null);
  const [baseMode, setBaseMode] = useState<"light" | "dark">(() => {
    const stored =
      typeof window !== "undefined"
        ? window.localStorage.getItem("themeBaseMode")
        : null;
    if (stored === "dark") return "dark";
    return "light";
  });

  const { user, logout } = useAuth();

  const { currentOrganizationId, organizationIds, currentOrganizationRole } =
    useCurrentOrganization();

  const { data: organization } = useFetchOrganization(
    currentOrganizationId || undefined,
  );

  const [profileOpen, setProfileOpen] = useState(false);
  const [organizationOpen, setOrganizationOpen] = useState(false);
  const { mode, setMode } = useThemeMode();

  const isCurrentOrgAdmin = currentOrganizationRole === "admin";
  const isCurrentOrgOrganizer = currentOrganizationRole === "organizer";
  const pendingInvites = useMemo(() => user?.pendingInvites ?? [], [user]);
  const desktopNavItems = navItems;
  const mobileNavItems = navItems.filter((item) => item.path !== "/plan");

  const displayName = useMemo(() => {
    if (!user) return "";
    const name = [user.firstName, user.lastName].filter(Boolean).join(" ");
    if (name) return name;
    if (user.idp_profile?.name) return user.idp_profile.name;
    if (user.email) return user.email.split("@")[0];
    return "";
  }, [user]);

  const initials = useMemo(() => {
    if (!displayName) return "MP";
    const parts = displayName.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }, [displayName]);

  const handleAvatarClick = (event: MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleMenuClose = () => setAnchorEl(null);
  const handleAdminClose = () => setAdminAnchorEl(null);

  const handleNavigate = (path: string) => {
    nav(path);
    handleMenuClose();
  };
  const handleMobileNavigate = (path: string) => {
    nav(path);
    setMobileNavOpen(false);
    setMobileAdminOpen(false);
  };
  const handleAdminNavigate = (path: string) => {
    nav(path);
    handleAdminClose();
  };
  const handleAdminTemplates = () => {
    if (currentOrganizationId) {
      nav(`/admin/organizations/${currentOrganizationId}/templates`);
    }
    handleAdminClose();
  };
  const handleAdminUsers = () => {
    nav("/admin/users");
    handleAdminClose();
  };
  const handleUploadMeet = () => {
    setUploadMeetOpen(true);
    handleAdminClose();
    setMobileNavOpen(false);
    setMobileAdminOpen(false);
  };

  const handleProfile = () => {
    setProfileOpen(true);
    handleMenuClose();
  };
  const handleOrganization = () => {
    setOrganizationOpen(true);
    handleMenuClose();
  };

  const handleLogout = () => {
    logout();
    handleMenuClose();
    nav("/login", { replace: true });
  };
  const handleMobileProfile = () => {
    setProfileOpen(true);
    setMobileNavOpen(false);
  };
  const handleMobileOrganization = () => {
    setOrganizationOpen(true);
    setMobileNavOpen(false);
  };
  const handleOpenProfileFromOrganization = () => {
    setOrganizationOpen(false);
    setProfileOpen(true);
  };
  const handleMobileLogout = () => {
    logout();
    setMobileNavOpen(false);
    nav("/login", { replace: true });
  };
  const handleOpenOrganizationFromProfile = () => {
    setProfileOpen(false);
    setOrganizationOpen(true);
  };

  const allowedThemeModes = useMemo(
    () => getAllowedThemeModes(organization?.theme),
    [organization?.theme],
  );

  const canLight = allowedThemeModes.includes("light");
  const canDark = allowedThemeModes.includes("dark");
  const canGlass = allowedThemeModes.includes("glass");

  const resolveNextBaseMode = (current: "light" | "dark") => {
    if (canLight && canDark) {
      return current === "dark" ? "light" : "dark";
    }
    if (canDark) return "dark";
    return "light";
  };

  const handleToggleLightDark = () => {
    const currentBase =
      mode === "glass" ? baseMode : mode === "dark" ? "dark" : "light";
    const nextBase = resolveNextBaseMode(currentBase);
    setBaseMode(nextBase);
    window.localStorage.setItem("themeBaseMode", nextBase);
    setMode(nextBase);
    handleMenuClose();
  };

  const handleToggleGlass = () => {
    if (!canGlass) return;
    if (mode === "glass") {
      setMode(baseMode);
    } else {
      setMode("glass");
    }
    handleMenuClose();
  };

  const logoSrc = getLogoSrc(mode, organization?.theme);
  const appBarLogoSrc = organization?.logoUrl || logoSrc;
  const appBarLogoAlt = organization?.logoUrl
    ? `${organization?.name || "Organisation"} logo`
    : "AdventureMeets logo";

  const accountMenu = (
    <Menu
      anchorEl={anchorEl}
      open={Boolean(anchorEl)}
      onClose={handleMenuClose}
      transformOrigin={{ vertical: "top", horizontal: "right" }}
    >
      {(canLight || canDark) && (
        <MenuItem
          onClick={handleToggleLightDark}
          disabled={!canLight || !canDark}
        >
          <ListItemIcon>
            {(mode === "glass" ? baseMode : mode) === "dark" ? (
              <LightModeIcon fontSize="small" />
            ) : (
              <DarkModeIcon fontSize="small" />
            )}
          </ListItemIcon>
          {(mode === "glass" ? baseMode : mode) === "dark"
            ? "Light mode"
            : "Dark mode"}
        </MenuItem>
      )}
      {canGlass && (
        <MenuItem onClick={handleToggleGlass}>
          <ListItemIcon>
            <ViewDayOutlinedIcon fontSize="small" />
          </ListItemIcon>
          {mode === "glass" ? "Disable glass mode" : "Enable glass mode"}
        </MenuItem>
      )}
      <MenuItem onClick={handleProfile} data-testid="account-profile-menu-item">
        <ListItemIcon>
          <PersonOutlineIcon fontSize="small" />
        </ListItemIcon>
        Profile
      </MenuItem>
      {isCurrentOrgAdmin ? (
        <MenuItem
          onClick={handleOrganization}
          data-testid="account-organization-menu-item"
        >
          <ListItemIcon>
            <ApartmentOutlinedIcon fontSize="small" />
          </ListItemIcon>
          Organisation
        </MenuItem>
      ) : null}
      <MenuItem onClick={handleLogout}>
        <ListItemIcon>
          <LogoutIcon fontSize="small" />
        </ListItemIcon>
        Logout
      </MenuItem>
      <Divider />
      <MenuItem onClick={() => handleNavigate("/privacy")}>
        <ListItemIcon>
          <PrivacyTipOutlinedIcon fontSize="small" />
        </ListItemIcon>
        Privacy
      </MenuItem>
      <MenuItem onClick={() => handleNavigate("/tnc")}>
        <ListItemIcon>
          <GavelOutlinedIcon fontSize="small" />
        </ListItemIcon>
        T&C's
      </MenuItem>
    </Menu>
  );

  useEffect(() => {
    const { image, color } = getOrganizationBackground(
      mode,
      organization?.theme,
    );
    document.body.style.backgroundColor = color;
    document.body.style.backgroundImage = `url("${image}")`;
    document.body.setAttribute("data-theme-base", baseMode);
    if (organization?.theme) {
      document.body.setAttribute("data-org-theme", organization.theme);
    } else {
      document.body.removeAttribute("data-org-theme");
    }
  }, [mode, organization?.theme, baseMode]);

  useEffect(() => {
    if (!allowedThemeModes.includes(mode)) {
      setMode(allowedThemeModes[0]);
    }
  }, [allowedThemeModes, mode, setMode]);

  useEffect(() => {
    if (mode === "light" || mode === "dark") {
      setBaseMode(mode);
      window.localStorage.setItem("themeBaseMode", mode);
    }
  }, [mode]);

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100dvh",
        overflow: "hidden",
      }}
    >
      {!isMobile && (
        <AppBar
          position="sticky"
          color="transparent"
          elevation={0}
          sx={{ borderBottom: 1, borderColor: "divider", top: 0 }}
        >
          <Toolbar>
            <Box
              component="img"
              src={appBarLogoSrc}
              alt={appBarLogoAlt}
              sx={{
                height: 36,
                width: "auto",
                objectFit: "contain",
                display: "block",
                mr: 3,
              }}
            />
            <Stack direction="row" spacing={2} alignItems="center">
              {desktopNavItems.map((item) => (
                <Box
                  key={item.path}
                  component="button"
                  onClick={() => handleNavigate(item.path)}
                  sx={{
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    fontSize: "0.95rem",
                    fontWeight: 600,
                    color: "text.primary",
                  }}
                >
                  {item.label}
                </Box>
              ))}
              {(isCurrentOrgAdmin || isCurrentOrgOrganizer) && (
                <Box
                  component="button"
                  onClick={(event) => setAdminAnchorEl(event.currentTarget)}
                  sx={{
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    fontSize: "0.95rem",
                    fontWeight: 600,
                    color: "text.primary",
                  }}
                >
                  Admin
                </Box>
              )}
            </Stack>
            <Box sx={{ flexGrow: 1 }} />
            <OrganizationSwitcherButton onClick={() => setOrgModalOpen(true)} />
            {user ? (
              <Tooltip title="Account">
                <IconButton
                  onClick={handleAvatarClick}
                  size="small"
                  sx={{ ml: 2 }}
                  aria-label="Open account menu"
                  data-testid="account-menu-button"
                >
                  <Avatar
                    src={user?.avatarUrl || undefined}
                    sx={{ width: 36, height: 36 }}
                  >
                    {initials}
                  </Avatar>
                </IconButton>
              </Tooltip>
            ) : (
              <Box sx={{ width: 52, height: 36, ml: 2 }} />
            )}
            {(isCurrentOrgAdmin || isCurrentOrgOrganizer) && (
              <Menu
                anchorEl={adminAnchorEl}
                open={Boolean(adminAnchorEl)}
                onClose={handleAdminClose}
                transformOrigin={{ vertical: "top", horizontal: "left" }}
              >
                {isCurrentOrgAdmin && (
                  <MenuItem
                    onClick={() => handleAdminNavigate("/admin/organizations")}
                  >
                    Organisations
                  </MenuItem>
                )}
                <MenuItem
                  onClick={handleAdminTemplates}
                  disabled={!currentOrganizationId}
                >
                  Templates
                </MenuItem>
                {isCurrentOrgAdmin && (
                  <>
                    <MenuItem
                      onClick={handleAdminUsers}
                      disabled={!currentOrganizationId}
                    >
                      Users
                    </MenuItem>
                    <MenuItem
                      onClick={() => handleAdminNavigate("/admin/reports")}
                      disabled={!currentOrganizationId}
                    >
                      Reports
                    </MenuItem>
                  </>
                )}
                <MenuItem
                  onClick={handleUploadMeet}
                  disabled={!currentOrganizationId}
                >
                  Upload meet report...
                </MenuItem>
              </Menu>
            )}
          </Toolbar>
        </AppBar>
      )}
      {isMobile && (
        <AppBar
          position="sticky"
          color="transparent"
          elevation={0}
          sx={{ borderBottom: 1, borderColor: "divider", top: 0 }}
        >
          <Toolbar sx={{ minHeight: 56 }}>
            <IconButton
              edge="start"
              color="inherit"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
            >
              <MenuIcon />
            </IconButton>
            <Box
              sx={{ flexGrow: 1, display: "flex", justifyContent: "center" }}
            >
              <Box
                component="img"
                src={appBarLogoSrc}
                alt={appBarLogoAlt}
                sx={{
                  height: 28,
                  width: "auto",
                  objectFit: "contain",
                  display: "block",
                }}
              />
            </Box>
            <Box
              sx={{
                minWidth: 34,
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
              }}
            >
              {mobileHeaderAction}
            </Box>
          </Toolbar>
          <Drawer
            anchor="left"
            open={mobileNavOpen}
            onClose={() => setMobileNavOpen(false)}
          >
            <Box sx={{ width: 280, py: 1 }}>
              <Box sx={{ px: 2, py: 1.25 }}>
                <Box
                  component="img"
                  src={appBarLogoSrc}
                  alt={appBarLogoAlt}
                  sx={{
                    height: 30,
                    width: "auto",
                    objectFit: "contain",
                    display: "block",
                  }}
                />
              </Box>
              <List>
                {mobileNavItems.map((item) => (
                  <ListItemButton
                    key={item.path}
                    onClick={() => handleMobileNavigate(item.path)}
                  >
                    <ListItemText primary={item.label} />
                  </ListItemButton>
                ))}
                {organizationIds.length > 1 && (
                  <ListItemButton
                    onClick={() => {
                      setOrgModalOpen(true);
                      setMobileNavOpen(false);
                    }}
                  >
                    <ListItemText primary="Switch organisation" />
                  </ListItemButton>
                )}
                {(isCurrentOrgAdmin || isCurrentOrgOrganizer) && (
                  <>
                    <ListItemButton
                      onClick={() => setMobileAdminOpen((open) => !open)}
                      aria-expanded={mobileAdminOpen}
                    >
                      <ListItemText primary="Admin" />
                    </ListItemButton>
                    {mobileAdminOpen && (
                      <List component="div" disablePadding>
                        {isCurrentOrgAdmin && (
                          <ListItemButton
                            sx={{ pl: 4 }}
                            onClick={() =>
                              handleMobileNavigate("/admin/organizations")
                            }
                          >
                            <ListItemText primary="Organisations" />
                          </ListItemButton>
                        )}
                        {currentOrganizationId && (
                          <ListItemButton
                            sx={{ pl: 4 }}
                            onClick={() =>
                              handleMobileNavigate(
                                `/admin/organizations/${currentOrganizationId}/templates`,
                              )
                            }
                          >
                            <ListItemText primary="Templates" />
                          </ListItemButton>
                        )}
                        {isCurrentOrgAdmin && (
                          <>
                            <ListItemButton
                              sx={{ pl: 4 }}
                              onClick={() =>
                                handleMobileNavigate("/admin/users")
                              }
                            >
                              <ListItemText primary="Users" />
                            </ListItemButton>
                            <ListItemButton
                              sx={{ pl: 4 }}
                              onClick={() =>
                                handleMobileNavigate("/admin/reports")
                              }
                            >
                              <ListItemText primary="Reports" />
                            </ListItemButton>
                          </>
                        )}
                        {currentOrganizationId && (
                          <ListItemButton
                            sx={{ pl: 4 }}
                            onClick={handleUploadMeet}
                          >
                            <ListItemText primary="Upload meet report..." />
                          </ListItemButton>
                        )}
                      </List>
                    )}
                  </>
                )}
              </List>
              <Divider sx={{ my: 1 }} />
              <List>
                {(canLight || canDark) && (
                  <ListItemButton
                    onClick={() => {
                      handleToggleLightDark();
                      setMobileNavOpen(false);
                    }}
                    disabled={!canLight || !canDark}
                  >
                    <ListItemIcon>
                      {(mode === "glass" ? baseMode : mode) === "dark" ? (
                        <LightModeIcon fontSize="small" />
                      ) : (
                        <DarkModeIcon fontSize="small" />
                      )}
                    </ListItemIcon>
                    <ListItemText
                      primary={
                        (mode === "glass" ? baseMode : mode) === "dark"
                          ? "Light mode"
                          : "Dark mode"
                      }
                    />
                  </ListItemButton>
                )}
                {canGlass && (
                  <ListItemButton
                    onClick={() => {
                      handleToggleGlass();
                      setMobileNavOpen(false);
                    }}
                  >
                    <ListItemIcon>
                      <ViewDayOutlinedIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText
                      primary={
                        mode === "glass"
                          ? "Disable glass mode"
                          : "Enable glass mode"
                      }
                    />
                  </ListItemButton>
                )}
                {user ? (
                  <>
                    <Box sx={{ px: 2, pb: 0.5, pt: 0.5 }}>
                      <Typography variant="overline" color="text.secondary">
                        Account
                      </Typography>
                    </Box>
                    <ListItemButton
                      onClick={handleMobileProfile}
                      data-testid="mobile-profile-menu-item"
                    >
                      <ListItemIcon>
                        <PersonOutlineIcon fontSize="small" />
                      </ListItemIcon>
                      <ListItemText primary="Profile" />
                    </ListItemButton>
                    {isCurrentOrgAdmin ? (
                      <ListItemButton
                        onClick={handleMobileOrganization}
                        data-testid="mobile-organization-menu-item"
                      >
                        <ListItemIcon>
                          <ApartmentOutlinedIcon fontSize="small" />
                        </ListItemIcon>
                        <ListItemText primary="Organisation" />
                      </ListItemButton>
                    ) : null}
                    <ListItemButton onClick={handleMobileLogout}>
                      <ListItemIcon>
                        <LogoutIcon fontSize="small" />
                      </ListItemIcon>
                      <ListItemText primary="Logout" />
                    </ListItemButton>
                    <Divider sx={{ my: 1 }} />
                  </>
                ) : null}
                <ListItemButton
                  onClick={() => handleMobileNavigate("/privacy")}
                >
                  <ListItemIcon>
                    <PrivacyTipOutlinedIcon fontSize="small" />
                  </ListItemIcon>
                  <ListItemText primary="Privacy" />
                </ListItemButton>
                <ListItemButton onClick={() => handleMobileNavigate("/tnc")}>
                  <ListItemIcon>
                    <GavelOutlinedIcon fontSize="small" />
                  </ListItemIcon>
                  <ListItemText primary="T&C's" />
                </ListItemButton>
              </List>
            </Box>
          </Drawer>
        </AppBar>
      )}
      {!isMobile && user ? accountMenu : null}
      <MaintenanceBanner message={user?.maintenanceMsg} />
      {currentOrganizationId &&
        (isCurrentOrgAdmin || isCurrentOrgOrganizer) && (
          <UploadMeetDialog
            open={uploadMeetOpen}
            organizationId={currentOrganizationId}
            onClose={() => setUploadMeetOpen(false)}
          />
        )}
      <Container
        maxWidth={isMobile ? false : "lg"}
        disableGutters={isMobile}
        sx={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          overscrollBehavior: "contain",
          py: isMobile ? 1 : 3,
          px: isMobile ? 1.5 : 0,
        }}
      >
        <Outlet context={{ setMobileHeaderAction }} />
      </Container>
      {isMobile ? (
        <>
          <Drawer
            anchor="bottom"
            open={profileOpen}
            onClose={() => setProfileOpen(false)}
            data-testid="profile-drawer"
            PaperProps={{
              sx: {
                borderTopLeftRadius: 16,
                borderTopRightRadius: 16,
                maxHeight: "85vh",
                overflow: "hidden",
              },
            }}
          >
            <Box sx={{ p: 2, height: "100%", overflowY: "auto" }}>
              <Stack
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                sx={{ mb: 1 }}
              >
                <Typography variant="h6">Profile</Typography>
                <IconButton
                  onClick={() => setProfileOpen(false)}
                  size="small"
                  aria-label="Close"
                >
                  <CloseIcon />
                </IconButton>
              </Stack>
              <ProfileContent
                open={profileOpen}
                onOpenOrganization={handleOpenOrganizationFromProfile}
              />
            </Box>
          </Drawer>
          <Drawer
            anchor="bottom"
            open={organizationOpen}
            onClose={() => setOrganizationOpen(false)}
            data-testid="organization-drawer"
            PaperProps={{
              sx: {
                borderTopLeftRadius: 16,
                borderTopRightRadius: 16,
                maxHeight: "85vh",
                overflow: "hidden",
              },
            }}
          >
            <Box sx={{ p: 2, height: "100%", overflowY: "auto" }}>
              <Stack
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                sx={{ mb: 1 }}
              >
                <Typography variant="h6">Organisation</Typography>
                <IconButton
                  onClick={() => setOrganizationOpen(false)}
                  size="small"
                  aria-label="Close"
                >
                  <CloseIcon />
                </IconButton>
              </Stack>
              <OrganizationContent
                open={organizationOpen}
                onOpenProfile={handleOpenProfileFromOrganization}
              />
            </Box>
          </Drawer>
        </>
      ) : (
        <>
          <ProfileModal
            open={profileOpen}
            onClose={() => setProfileOpen(false)}
            onOpenOrganization={handleOpenOrganizationFromProfile}
          />
          <OrganizationModal
            open={organizationOpen}
            onClose={() => setOrganizationOpen(false)}
            onOpenProfile={handleOpenProfileFromOrganization}
          />
        </>
      )}
      <ChooseOrganizationModal
        open={Boolean(user) && (orgModalOpen || !currentOrganizationId)}
        onClose={() => setOrgModalOpen(false)}
        disableClose={Boolean(user) && !currentOrganizationId}
      />
      {user ? (
        <PendingInvitePromptModal pendingInvites={pendingInvites} />
      ) : null}
    </Box>
  );
}

export default MainLayout;
